const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '.env'), override: true });

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const XLSX = require('xlsx');

const {
  initDatabase,
  getStore,
  saveJsonStore,
  getDbMode,
  nextId,
  computePartidaMetrics,
  enrichPresupuesto,
  enrichCertificado,
  enrichPacItem,
  inferLineaIdForPacItem,
  generateVerificationCode
} = require('./db');

const {
  ROLES,
  evaluatePasswordPolicy,
  generateSecurePassword,
  signToken,
  authenticateToken,
  requireRoles
} = require('./middleware/auth');

const { generateCdpPdfBuffer } = require('./services/pdfGenerator');
const { notifyWorkflowEvent, sendTestEmail } = require('./services/notifier');

const app = express();
const PORT = Number(process.env.PORT || 3010);

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Cabeceras de seguridad HTTP (estándar OWASP)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// CORS restringido a orígenes autorizados
const allowedOrigins = (process.env.CORS_ORIGINS || process.env.APP_PUBLIC_URL || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) return cb(null, true);
    if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error('Origen no permitido por política CORS.'));
  },
  credentials: true
}));
app.use(express.json({ limit: '15mb' }));

// Rate Limiter en memoria (anti fuerza bruta y anti-enumeración)
function createRateLimiter({ windowMs, max, message }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits.entries()) {
      if (v.resetAt <= now) hits.delete(k);
    }
  }, Math.min(windowMs, 60000)).unref();

  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const rec = hits.get(ip);
    if (!rec || rec.resetAt <= now) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }
    rec.count += 1;
    if (rec.count > max) {
      return res.status(429).json({ status: 'error', message });
    }
    next();
  };
}

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Demasiados intentos de inicio de sesión desde esta IP. Intente nuevamente en 15 minutos.'
});

const verifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: 'Límite de consultas excedido. Intente nuevamente en unos minutos.'
});

function logSecurityEvent(req, { accion, usuario, detalle, nivel = 'INFO' }) {
  try {
    const store = getStore();
    if (!Array.isArray(store.audit_logs)) store.audit_logs = [];
    store.audit_logs.unshift({
      id: nextId(store.audit_logs),
      fecha: new Date().toISOString(),
      ip: req.ip || req.socket?.remoteAddress || '-',
      accion,
      usuario: usuario || req.user?.username || 'anonimo',
      nivel,
      detalle
    });
    if (store.audit_logs.length > 500) store.audit_logs = store.audit_logs.slice(0, 500);
    saveJsonStore();
  } catch {}
}

// Carpeta de respaldos adjuntos
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.xlsx', '.xls', '.docx', '.doc', '.csv']);
const uploadMemory = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const uploadDisk = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}_${safe}`);
    }
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error(`Tipo de archivo no permitido (${ext}). Solo se aceptan PDF, imágenes, Excel, Word o CSV.`));
    }
    cb(null, true);
  }
});

// ============================================================================
// HEALTH & PUBLIC VERIFICATION
// ============================================================================
app.get('/api/health', (_req, res) => {
  const store = getStore();
  res.json({
    status: 'ok',
    service: 'CDP-2027 CMDS',
    version: '1.0.0',
    dbMode: getDbMode(),
    anioActivo: store.configuracion.anio_activo,
    timestamp: new Date().toISOString()
  });
});

app.get('/api/cdp/verificar/:codigo', verifyRateLimiter, (req, res) => {
  const store = getStore();
  const code = String(req.params.codigo || '').trim().toUpperCase();
  const cdp = store.certificados.find(
    c =>
      String(c.codigo_verificacion || '').toUpperCase() === code ||
      String(c.codigo_certificado || '').toUpperCase() === code
  );
  if (!cdp) {
    return res.status(404).json({ status: 'error', message: 'Certificado no encontrado con el código indicado.' });
  }
  const enriched = enrichCertificado(cdp);
  res.json({
    status: 'ok',
    valido: cdp.estado === 'APROBADO_DAF',
    certificado: {
      codigo_certificado: enriched.codigo_certificado,
      codigo_verificacion: enriched.codigo_verificacion,
      numero_correlativo: enriched.numero_correlativo,
      anio: enriched.anio,
      estado: enriched.estado,
      formato_cgr: enriched.formato_cgr,
      fecha_emision: enriched.fecha_emision,
      entidad: enriched.snapshot_entidad_nombre || store.configuracion.nombre_entidad,
      codigo_estado_id: enriched.snapshot_entidad_id_estado || store.configuracion.codigo_estado_id,
      nombre_proyecto: enriched.nombre_proyecto,
      linea_nombre: enriched.linea_nombre,
      departamento_nombre: enriched.departamento_nombre,
      imputacion: enriched.snapshot_imputacion_texto || `${enriched.imputacion_codigo} — ${enriched.imputacion_nombre}`,
      monto_acto: enriched.snapshot_monto_acto ?? enriched.monto_solicitado,
      monto_total_ppto: enriched.snapshot_monto_total,
      comprometido_previo: enriched.snapshot_comprometido_previo,
      saldo_final: enriched.snapshot_saldo_final,
      codigo_inversion: enriched.codigo_inversion,
      tipo_codigo_inversion: enriched.tipo_codigo_inversion,
      total_compromisos_futuros: enriched.total_compromisos_futuros,
      firmante_nombre: enriched.snapshot_firmante_nombre,
      firmante_cargo: enriched.snapshot_firmante_cargo,
      motivo_anulacion: enriched.motivo_anulacion
    }
  });
});

// ============================================================================
// AUTHENTICATION
// ============================================================================
app.post('/api/auth/login', loginRateLimiter, async (req, res) => {
  try {
    const store = getStore();
    const { username, password } = req.body || {};
    const identifier = String(username || '').trim().toLowerCase();
    if (!identifier || !password) {
      return res.status(400).json({ status: 'error', message: 'Ingrese usuario/correo y contraseña.' });
    }

    const user = store.usuarios.find(
      u =>
        u.username.toLowerCase() === identifier ||
        u.email.toLowerCase() === identifier ||
        String(u.rut || '').replace(/[.-]/g, '').toLowerCase() === identifier.replace(/[.-]/g, '')
    );

    if (!user || !user.activo) {
      logSecurityEvent(req, { accion: 'LOGIN_FALLIDO', usuario: identifier, nivel: 'WARN', detalle: 'Usuario inexistente o inactivo.' });
      return res.status(401).json({ status: 'error', message: 'Credenciales inválidas o usuario inactivo.' });
    }

    if (user.bloqueado_hasta && new Date(user.bloqueado_hasta) > new Date()) {
      logSecurityEvent(req, { accion: 'LOGIN_BLOQUEADO', usuario: user.username, nivel: 'WARN', detalle: 'Intento sobre cuenta bloqueada.' });
      return res.status(423).json({
        status: 'error',
        message: 'Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intente en unos minutos.'
      });
    }

    const ok = await bcrypt.compare(String(password), user.password_hash);
    if (!ok) {
      user.intentos_fallidos = Number(user.intentos_fallidos || 0) + 1;
      if (user.intentos_fallidos >= 5) {
        user.bloqueado_hasta = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        logSecurityEvent(req, { accion: 'CUENTA_BLOQUEADA', usuario: user.username, nivel: 'ALERT', detalle: 'Bloqueo 15 min tras 5 intentos fallidos.' });
      } else {
        logSecurityEvent(req, { accion: 'LOGIN_FALLIDO', usuario: user.username, nivel: 'WARN', detalle: `Contraseña incorrecta (intento ${user.intentos_fallidos}/5).` });
      }
      saveJsonStore();
      return res.status(401).json({ status: 'error', message: 'Usuario o contraseña incorrectos.' });
    }

    user.intentos_fallidos = 0;
    user.bloqueado_hasta = null;
    logSecurityEvent(req, { accion: 'LOGIN_EXITOSO', usuario: user.username, nivel: 'INFO', detalle: `Inicio de sesión (${user.rol}).` });
    saveJsonStore();

    const token = signToken(user);
    const dep = store.departamentos.find(d => d.id === user.departamento_id);
    res.json({
      status: 'ok',
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        rut: user.rut,
        nombre: user.nombre,
        cargo: user.cargo,
        rol: user.rol,
        departamento_id: user.departamento_id,
        departamento_nombre: dep?.nombre || 'CASA CENTRAL',
        debe_cambiar_clave: !!user.debe_cambiar_clave
      }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  const store = getStore();
  const user = store.usuarios.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ status: 'error', message: 'Usuario no encontrado.' });
  const dep = store.departamentos.find(d => d.id === user.departamento_id);
  res.json({
    status: 'ok',
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      rut: user.rut,
      nombre: user.nombre,
      cargo: user.cargo,
      rol: user.rol,
      departamento_id: user.departamento_id,
      departamento_nombre: dep?.nombre || 'CASA CENTRAL',
      debe_cambiar_clave: !!user.debe_cambiar_clave
    }
  });
});

app.post('/api/auth/change-password', authenticateToken, async (req, res) => {
  try {
    const store = getStore();
    const { currentPassword, newPassword } = req.body || {};
    const user = store.usuarios.find(u => u.id === req.user.id);
    if (!user) return res.status(404).json({ status: 'error', message: 'Usuario no encontrado.' });

    const ok = await bcrypt.compare(String(currentPassword || ''), user.password_hash);
    if (!ok) return res.status(400).json({ status: 'error', message: 'La contraseña actual es incorrecta.' });

    const policy = evaluatePasswordPolicy(newPassword);
    if (!policy.valid) return res.status(400).json({ status: 'error', message: policy.firstError });

    user.password_hash = await bcrypt.hash(String(newPassword), 10);
    user.debe_cambiar_clave = false;
    logSecurityEvent(req, { accion: 'CAMBIO_CLAVE', usuario: user.username, nivel: 'INFO', detalle: 'Usuario actualizó su propia contraseña.' });
    saveJsonStore();

    res.json({ status: 'ok', message: 'Contraseña actualizada correctamente.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// ============================================================================
// DASHBOARD EJECUTIVO
// ============================================================================
app.get('/api/dashboard', authenticateToken, (req, res) => {
  const store = getStore();
  const anio = Number(req.query.anio || store.configuracion.anio_activo || 2027);

  const partidas = store.presupuestos.filter(p => p.anio === anio).map(enrichPresupuesto);
  const cdps = store.certificados.filter(c => c.anio === anio).map(enrichCertificado);

  const totalVigente = partidas.reduce((a, p) => a + p.monto_vigente, 0);
  const totalReservado = partidas.reduce((a, p) => a + p.monto_reservado, 0);
  const totalComprometido = partidas.reduce((a, p) => a + p.monto_comprometido, 0);
  const totalDisponible = partidas.reduce((a, p) => a + p.saldo_disponible, 0);
  const porcentajeEjecucion = totalVigente > 0
    ? Number((((totalComprometido + totalReservado) / totalVigente) * 100).toFixed(1))
    : 0;

  // Agrupación por Línea de Financiamiento
  const porLineaMap = new Map();
  for (const p of partidas) {
    const key = p.linea_financiamiento_id;
    if (!porLineaMap.has(key)) {
      porLineaMap.set(key, {
        linea_id: key,
        codigo: p.linea_codigo,
        nombre: p.linea_nombre,
        sector: p.linea_sector,
        vigente: 0,
        reservado: 0,
        comprometido: 0,
        disponible: 0
      });
    }
    const item = porLineaMap.get(key);
    item.vigente += p.monto_vigente;
    item.reservado += p.monto_reservado;
    item.comprometido += p.monto_comprometido;
    item.disponible += p.saldo_disponible;
  }

  // Agrupación por Subtítulo CGR
  const subtituloLabels = {
    '22': 'Subtítulo 22 (Bienes y Servicios)',
    '24': 'Subtítulo 24 (Transf. Corrientes)',
    '29': 'Subtítulo 29 (Activos No Financieros)',
    '31': 'Subtítulo 31 (Iniciativas Inversión)',
    '33': 'Subtítulo 33 (Transf. Capital)'
  };
  const porSubMap = new Map();
  for (const p of partidas) {
    const sub = p.subtitulo || '22';
    if (!porSubMap.has(sub)) {
      porSubMap.set(sub, {
        subtitulo: sub,
        nombre: subtituloLabels[sub] || `Subtítulo ${sub}`,
        vigente: 0,
        comprometido: 0,
        reservado: 0,
        disponible: 0
      });
    }
    const s = porSubMap.get(sub);
    s.vigente += p.monto_vigente;
    s.comprometido += p.monto_comprometido;
    s.reservado += p.monto_reservado;
    s.disponible += p.saldo_disponible;
  }

  const alertasSaldoBajo = partidas
    .filter(p => p.monto_vigente > 0 && p.saldo_disponible / p.monto_vigente <= 0.2)
    .sort((a, b) => a.saldo_disponible / a.monto_vigente - b.saldo_disponible / b.monto_vigente)
    .slice(0, 8);

  const conteoEstados = {
    INGRESADO: cdps.filter(c => c.estado === 'INGRESADO').length,
    ACEPTADO_PPTO: cdps.filter(c => c.estado === 'ACEPTADO_PPTO').length,
    APROBADO_DAF: cdps.filter(c => c.estado === 'APROBADO_DAF').length,
    RECHAZADOS: cdps.filter(c => c.estado === 'RECHAZADO_PPTO' || c.estado === 'RECHAZADO_DAF').length,
    ANULADO: cdps.filter(c => c.estado === 'ANULADO').length
  };

  const pacList = (store.pac_items || []).filter(i => i.anio === anio && i.activo).map(enrichPacItem);
  const pacResumen = {
    totalItems: pacList.length,
    totalMontoPac: pacList.reduce((a, x) => a + Number(x.monto_estimado || 0), 0),
    totalEmitido: pacList.reduce((a, x) => a + Number(x.monto_emitido_cdp || 0), 0),
    totalReservado: pacList.reduce((a, x) => a + Number(x.monto_reservado_cdp || 0), 0),
    itemsConCdp: pacList.filter(x => x.cdp_count > 0).length,
    totalSub22: pacList.filter(x => x.subtitulo === '22').reduce((a, x) => a + Number(x.monto_estimado || 0), 0),
    totalSub29: pacList.filter(x => x.subtitulo === '29').reduce((a, x) => a + Number(x.monto_estimado || 0), 0)
  };

  res.json({
    status: 'ok',
    anio,
    kpis: {
      totalVigente,
      totalReservado,
      totalComprometido,
      totalDisponible,
      porcentajeEjecucion,
      totalPartidas: partidas.length,
      totalCdps: cdps.length,
      conteoEstados
    },
    pacResumen,
    porLinea: Array.from(porLineaMap.values()).sort((a, b) => b.vigente - a.vigente),
    porSubtitulo: Array.from(porSubMap.values()).sort((a, b) => a.subtitulo.localeCompare(b.subtitulo)),
    alertasSaldoBajo,
    ultimosCdps: cdps.slice().sort((a, b) => b.id - a.id).slice(0, 8)
  });
});

// ============================================================================
// MANTENEDORES
// ============================================================================
app.get('/api/mantenedores/catalogos', authenticateToken, (_req, res) => {
  const store = getStore();
  res.json({
    status: 'ok',
    configuracion: store.configuracion,
    lineas: store.lineas_financiamiento,
    imputaciones: store.imputaciones,
    departamentos: store.departamentos,
    firmantes: store.firmantes
  });
});

// Líneas de Financiamiento
app.get('/api/mantenedores/lineas', authenticateToken, (_req, res) => {
  res.json({ status: 'ok', data: getStore().lineas_financiamiento });
});

app.post('/api/mantenedores/lineas', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const { codigo, nombre, sector, descripcion } = req.body || {};
  if (!codigo || !nombre) return res.status(400).json({ status: 'error', message: 'Código y nombre son obligatorios.' });
  const codNorm = String(codigo).trim().toUpperCase();
  if (store.lineas_financiamiento.some(l => l.codigo.toUpperCase() === codNorm)) {
    return res.status(409).json({ status: 'error', message: `Ya existe una línea con código ${codNorm}.` });
  }
  const nuevo = {
    id: nextId(store.lineas_financiamiento),
    codigo: codNorm,
    nombre: String(nombre).trim().toUpperCase(),
    sector: sector || 'ADMINISTRACION',
    descripcion: String(descripcion || '').trim(),
    activo: true
  };
  store.lineas_financiamiento.push(nuevo);
  saveJsonStore();
  res.status(201).json({ status: 'ok', data: nuevo, message: 'Línea de financiamiento creada.' });
});

app.put('/api/mantenedores/lineas/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const item = store.lineas_financiamiento.find(l => l.id === Number(req.params.id));
  if (!item) return res.status(404).json({ status: 'error', message: 'Línea no encontrada.' });
  const { codigo, nombre, sector, descripcion, activo } = req.body || {};
  if (codigo) item.codigo = String(codigo).trim().toUpperCase();
  if (nombre) item.nombre = String(nombre).trim().toUpperCase();
  if (sector) item.sector = sector;
  if (descripcion !== undefined) item.descripcion = String(descripcion).trim();
  if (activo !== undefined) item.activo = !!activo;
  saveJsonStore();
  res.json({ status: 'ok', data: item, message: 'Línea de financiamiento actualizada.' });
});

app.delete('/api/mantenedores/lineas/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const id = Number(req.params.id);
  const idx = store.lineas_financiamiento.findIndex(l => l.id === id);
  if (idx === -1) return res.status(404).json({ status: 'error', message: 'Línea de financiamiento no encontrada.' });
  const enUsoPpto = store.presupuestos.some(p => p.linea_financiamiento_id === id);
  const enUsoCdp = store.certificados.some(c => c.linea_financiamiento_id === id);
  if (enUsoPpto || enUsoCdp) {
    return res.status(409).json({
      status: 'error',
      message: 'No se puede eliminar esta línea porque tiene partidas presupuestarias o CDPs asociados. Puede editarla y marcarla como Inactiva.'
    });
  }
  store.lineas_financiamiento.splice(idx, 1);
  saveJsonStore();
  res.json({ status: 'ok', message: 'Línea de financiamiento eliminada.' });
});

// Clasificador Presupuestario (Imputaciones 22/24/31/33)
app.get('/api/mantenedores/imputaciones', authenticateToken, (_req, res) => {
  res.json({ status: 'ok', data: getStore().imputaciones });
});

app.post('/api/mantenedores/imputaciones', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const { subtitulo, item, asignacion, subasignacion, nombre, cod_gasto_mp } = req.body || {};
  if (!['22', '24', '29', '31', '33'].includes(String(subtitulo))) {
    return res.status(400).json({ status: 'error', message: 'El subtítulo debe ser 22, 24, 29, 31 o 33.' });
  }
  if (!item || !nombre) {
    return res.status(400).json({ status: 'error', message: 'Ítem y nombre son obligatorios.' });
  }
  const it = String(item).trim().padStart(2, '0');
  const asigRaw = String(asignacion || '').trim();
  const asig = asigRaw ? asigRaw.padStart(3, '0') : '';
  const suba = String(subasignacion || '').trim();
  const codigo_completo = asig
    ? (suba ? `${subtitulo}-${it}-${asig}-${suba}` : `${subtitulo}-${it}-${asig}`)
    : `${subtitulo}-${it}`;
  if (store.imputaciones.some(i => i.codigo_completo === codigo_completo)) {
    return res.status(409).json({ status: 'error', message: `La imputación ${codigo_completo} ya existe.` });
  }
  const nuevo = {
    id: nextId(store.imputaciones),
    subtitulo: String(subtitulo),
    item: it,
    asignacion: asig,
    subasignacion: suba,
    codigo_completo,
    nombre: String(nombre).trim(),
    cod_gasto_mp: cod_gasto_mp ? Number(cod_gasto_mp) : null,
    activo: true
  };
  store.imputaciones.push(nuevo);
  saveJsonStore();
  res.status(201).json({ status: 'ok', data: nuevo, message: `Imputación ${codigo_completo} creada.` });
});

app.put('/api/mantenedores/imputaciones/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const imp = store.imputaciones.find(i => i.id === Number(req.params.id));
  if (!imp) return res.status(404).json({ status: 'error', message: 'Imputación no encontrada.' });
  const { subtitulo, item, asignacion, subasignacion, nombre, cod_gasto_mp, activo } = req.body || {};
  if (subtitulo !== undefined) {
    if (!['22', '24', '29', '31', '33'].includes(String(subtitulo))) {
      return res.status(400).json({ status: 'error', message: 'El subtítulo debe ser 22, 24, 29, 31 o 33.' });
    }
    imp.subtitulo = String(subtitulo);
  }
  if (item !== undefined && String(item).trim()) imp.item = String(item).trim().padStart(2, '0');
  if (asignacion !== undefined) {
    const asigRaw = String(asignacion || '').trim();
    imp.asignacion = asigRaw ? asigRaw.padStart(3, '0') : '';
  }
  if (subasignacion !== undefined) imp.subasignacion = String(subasignacion || '').trim();
  const nuevoCodigo = imp.asignacion
    ? (imp.subasignacion ? `${imp.subtitulo}-${imp.item}-${imp.asignacion}-${imp.subasignacion}` : `${imp.subtitulo}-${imp.item}-${imp.asignacion}`)
    : `${imp.subtitulo}-${imp.item}`;
  if (nuevoCodigo !== imp.codigo_completo && store.imputaciones.some(i => i.id !== imp.id && i.codigo_completo === nuevoCodigo)) {
    return res.status(409).json({ status: 'error', message: `Ya existe otra imputación con el código ${nuevoCodigo}.` });
  }
  imp.codigo_completo = nuevoCodigo;
  if (nombre) imp.nombre = String(nombre).trim();
  if (cod_gasto_mp !== undefined) imp.cod_gasto_mp = cod_gasto_mp ? Number(cod_gasto_mp) : null;
  if (activo !== undefined) imp.activo = !!activo;
  saveJsonStore();
  res.json({ status: 'ok', data: imp, message: 'Imputación actualizada.' });
});

app.delete('/api/mantenedores/imputaciones/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const id = Number(req.params.id);
  const idx = store.imputaciones.findIndex(i => i.id === id);
  if (idx === -1) return res.status(404).json({ status: 'error', message: 'Imputación no encontrada.' });
  const enUsoPpto = store.presupuestos.some(p => p.imputacion_id === id);
  const enUsoCdp = store.certificados.some(c => c.imputacion_id === id);
  if (enUsoPpto || enUsoCdp) {
    return res.status(409).json({
      status: 'error',
      message: 'No se puede eliminar esta imputación porque tiene partidas presupuestarias o CDPs asociados. Puede editarla y marcarla como Inactiva.'
    });
  }
  store.imputaciones.splice(idx, 1);
  saveJsonStore();
  res.json({ status: 'ok', message: 'Imputación eliminada.' });
});

// Departamentos
app.get('/api/mantenedores/departamentos', authenticateToken, (_req, res) => {
  res.json({ status: 'ok', data: getStore().departamentos });
});

app.post('/api/mantenedores/departamentos', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const { codigo, nombre, sector, jefe_nombre, correo } = req.body || {};
  if (!codigo || !nombre) return res.status(400).json({ status: 'error', message: 'Código y nombre son obligatorios.' });
  const nuevo = {
    id: nextId(store.departamentos),
    codigo: String(codigo).trim().toUpperCase(),
    nombre: String(nombre).trim().toUpperCase(),
    sector: sector || 'ADMINISTRACION',
    jefe_nombre: String(jefe_nombre || '').trim(),
    correo: String(correo || '').trim(),
    activo: true
  };
  store.departamentos.push(nuevo);
  saveJsonStore();
  res.status(201).json({ status: 'ok', data: nuevo, message: 'Departamento creado.' });
});

app.put('/api/mantenedores/departamentos/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const dep = store.departamentos.find(d => d.id === Number(req.params.id));
  if (!dep) return res.status(404).json({ status: 'error', message: 'Departamento no encontrado.' });
  const { codigo, nombre, sector, jefe_nombre, correo, activo } = req.body || {};
  if (codigo) dep.codigo = String(codigo).trim().toUpperCase();
  if (nombre) dep.nombre = String(nombre).trim().toUpperCase();
  if (sector) dep.sector = sector;
  if (jefe_nombre !== undefined) dep.jefe_nombre = String(jefe_nombre).trim();
  if (correo !== undefined) dep.correo = String(correo).trim();
  if (activo !== undefined) dep.activo = !!activo;
  saveJsonStore();
  res.json({ status: 'ok', data: dep, message: 'Departamento actualizado.' });
});

app.delete('/api/mantenedores/departamentos/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const id = Number(req.params.id);
  const idx = store.departamentos.findIndex(d => d.id === id);
  if (idx === -1) return res.status(404).json({ status: 'error', message: 'Departamento no encontrado.' });
  const enUsoCdp = store.certificados.some(c => c.departamento_id === id);
  const enUsoUsr = store.usuarios.some(u => u.departamento_id === id);
  if (enUsoCdp || enUsoUsr) {
    return res.status(409).json({
      status: 'error',
      message: 'No se puede eliminar este departamento porque tiene usuarios o CDPs asociados. Puede editarlo y marcarlo como Inactivo.'
    });
  }
  store.departamentos.splice(idx, 1);
  saveJsonStore();
  res.json({ status: 'ok', message: 'Departamento eliminado.' });
});

// Firmantes
app.get('/api/mantenedores/firmantes', authenticateToken, (_req, res) => {
  res.json({ status: 'ok', data: getStore().firmantes });
});

app.post('/api/mantenedores/firmantes', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const { rut, nombre_completo, cargo, calidad_juridica, decreto_delegacion, es_titular } = req.body || {};
  if (!nombre_completo || !cargo) return res.status(400).json({ status: 'error', message: 'Nombre completo y cargo son obligatorios.' });
  if (es_titular) {
    store.firmantes.forEach(f => { f.es_titular = false; });
  }
  const nuevo = {
    id: nextId(store.firmantes),
    rut: String(rut || '').trim(),
    nombre_completo: String(nombre_completo).trim().toUpperCase(),
    cargo: String(cargo).trim(),
    calidad_juridica: calidad_juridica || 'PLANTA',
    decreto_delegacion: String(decreto_delegacion || '').trim(),
    es_titular: !!es_titular,
    activo: true
  };
  store.firmantes.push(nuevo);
  saveJsonStore();
  res.status(201).json({ status: 'ok', data: nuevo, message: 'Firmante autorizado registrado.' });
});

app.put('/api/mantenedores/firmantes/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const f = store.firmantes.find(x => x.id === Number(req.params.id));
  if (!f) return res.status(404).json({ status: 'error', message: 'Firmante no encontrado.' });
  const { rut, nombre_completo, cargo, calidad_juridica, decreto_delegacion, es_titular, activo } = req.body || {};
  if (es_titular) {
    store.firmantes.forEach(item => { item.es_titular = false; });
  }
  if (rut !== undefined) f.rut = String(rut).trim();
  if (nombre_completo) f.nombre_completo = String(nombre_completo).trim().toUpperCase();
  if (cargo) f.cargo = String(cargo).trim();
  if (calidad_juridica) f.calidad_juridica = calidad_juridica;
  if (decreto_delegacion !== undefined) f.decreto_delegacion = String(decreto_delegacion).trim();
  if (es_titular !== undefined) f.es_titular = !!es_titular;
  if (activo !== undefined) f.activo = !!activo;
  saveJsonStore();
  res.json({ status: 'ok', data: f, message: 'Firmante actualizado.' });
});

app.delete('/api/mantenedores/firmantes/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const id = Number(req.params.id);
  const idx = store.firmantes.findIndex(f => f.id === id);
  if (idx === -1) return res.status(404).json({ status: 'error', message: 'Firmante no encontrado.' });
  if (store.certificados.some(c => c.firmante_id === id)) {
    return res.status(409).json({
      status: 'error',
      message: 'No se puede eliminar este firmante porque ya ha suscrito CDPs oficiales. Puede editarlo y marcarlo como Inactivo.'
    });
  }
  store.firmantes.splice(idx, 1);
  saveJsonStore();
  res.json({ status: 'ok', message: 'Firmante eliminado.' });
});

// Configuración Institucional CGR
app.get('/api/mantenedores/configuracion', authenticateToken, (_req, res) => {
  const cfg = getStore().configuracion;
  res.json({ status: 'ok', data: { ...cfg, smtp_pass: cfg.smtp_pass ? '********' : '' } });
});

app.put('/api/mantenedores/configuracion', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const {
    nombre_entidad, codigo_estado_id, direccion_pie, fono_pie, sitio_web, anio_activo,
    smtp_enabled, smtp_host, smtp_port, smtp_secure, smtp_user, smtp_pass, correo_presupuesto, correo_daf
  } = req.body || {};
  if (nombre_entidad) store.configuracion.nombre_entidad = String(nombre_entidad).trim().toUpperCase();
  if (codigo_estado_id) store.configuracion.codigo_estado_id = String(codigo_estado_id).trim();
  if (direccion_pie !== undefined) store.configuracion.direccion_pie = String(direccion_pie).trim();
  if (fono_pie !== undefined) store.configuracion.fono_pie = String(fono_pie).trim();
  if (sitio_web !== undefined) store.configuracion.sitio_web = String(sitio_web).trim();
  if (anio_activo) store.configuracion.anio_activo = Number(anio_activo);
  if (smtp_enabled !== undefined) store.configuracion.smtp_enabled = !!smtp_enabled;
  if (smtp_host !== undefined) store.configuracion.smtp_host = String(smtp_host).trim();
  if (smtp_port !== undefined) store.configuracion.smtp_port = Number(smtp_port || 587);
  if (smtp_secure !== undefined) store.configuracion.smtp_secure = !!smtp_secure;
  if (smtp_user !== undefined) store.configuracion.smtp_user = String(smtp_user).trim();
  if (smtp_pass !== undefined && String(smtp_pass).trim() !== '' && String(smtp_pass).trim() !== '********') {
    store.configuracion.smtp_pass = String(smtp_pass);
  }
  if (correo_presupuesto !== undefined) store.configuracion.correo_presupuesto = String(correo_presupuesto).trim();
  if (correo_daf !== undefined) store.configuracion.correo_daf = String(correo_daf).trim();
  saveJsonStore();
  res.json({ status: 'ok', data: { ...store.configuracion, smtp_pass: store.configuracion.smtp_pass ? '********' : '' }, message: 'Parámetros institucionales CGR y correo actualizados.' });
});

app.post('/api/mantenedores/configuracion/probar-correo', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), async (req, res) => {
  try {
    const dest = String(req.body?.destinatario || req.user.email || '').trim();
    if (!dest || !dest.includes('@')) return res.status(400).json({ status: 'error', message: 'Ingrese un correo destinatario válido.' });
    await sendTestEmail(dest);
    res.json({ status: 'ok', message: `Correo de prueba enviado correctamente a ${dest}.` });
  } catch (err) {
    res.status(400).json({ status: 'error', message: `Error SMTP: ${err.message}` });
  }
});

// Notificaciones internas del usuario en sesión
app.get('/api/notificaciones', authenticateToken, (req, res) => {
  const store = getStore();
  const mine = (store.notificaciones || []).filter(n => n.usuario_id === req.user.id).slice(0, 40);
  const noLeidas = mine.filter(n => !n.leida).length;
  res.json({ status: 'ok', noLeidas, data: mine });
});

app.put('/api/notificaciones/leer-todas', authenticateToken, (req, res) => {
  const store = getStore();
  (store.notificaciones || []).forEach(n => {
    if (n.usuario_id === req.user.id) n.leida = true;
  });
  saveJsonStore();
  res.json({ status: 'ok' });
});

app.put('/api/notificaciones/:id/leer', authenticateToken, (req, res) => {
  const store = getStore();
  const n = (store.notificaciones || []).find(x => x.id === Number(req.params.id) && x.usuario_id === req.user.id);
  if (n) {
    n.leida = true;
    saveJsonStore();
  }
  res.json({ status: 'ok' });
});

// Usuarios
app.get('/api/mantenedores/usuarios', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (_req, res) => {
  const store = getStore();
  const data = store.usuarios.map(u => {
    const dep = store.departamentos.find(d => d.id === u.departamento_id);
    return {
      id: u.id,
      username: u.username,
      email: u.email,
      rut: u.rut,
      nombre: u.nombre,
      cargo: u.cargo,
      rol: u.rol,
      departamento_id: u.departamento_id,
      departamento_nombre: dep?.nombre || '-',
      activo: u.activo,
      debe_cambiar_clave: !!u.debe_cambiar_clave,
      bloqueado: !!(u.bloqueado_hasta && new Date(u.bloqueado_hasta) > new Date())
    };
  });
  res.json({ status: 'ok', data });
});

app.post('/api/mantenedores/usuarios', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA), async (req, res) => {
  try {
    const store = getStore();
    const { username, email, rut, nombre, cargo, rol, departamento_id, password } = req.body || {};
    if (!username || !email || !nombre || !rol) {
      return res.status(400).json({ status: 'error', message: 'Usuario, correo, nombre y rol son obligatorios.' });
    }
    if (store.usuarios.some(u => u.username.toLowerCase() === String(username).trim().toLowerCase() || u.email.toLowerCase() === String(email).trim().toLowerCase())) {
      return res.status(409).json({ status: 'error', message: 'Ya existe un usuario con ese nombre o correo.' });
    }
    const pwd = password || generateSecurePassword(14);
    const policy = evaluatePasswordPolicy(pwd);
    if (!policy.valid) return res.status(400).json({ status: 'error', message: policy.firstError });

    const nuevo = {
      id: nextId(store.usuarios),
      username: String(username).trim().toLowerCase(),
      email: String(email).trim().toLowerCase(),
      rut: String(rut || '').trim(),
      nombre: String(nombre).trim(),
      cargo: String(cargo || '').trim(),
      departamento_id: departamento_id ? Number(departamento_id) : null,
      password_hash: await bcrypt.hash(pwd, 12),
      rol,
      debe_cambiar_clave: true,
      intentos_fallidos: 0,
      bloqueado_hasta: null,
      activo: true,
      created_at: new Date().toISOString()
    };
    store.usuarios.push(nuevo);
    logSecurityEvent(req, { accion: 'USUARIO_CREADO', detalle: `Creado usuario '${nuevo.username}' con perfil ${nuevo.rol}.` });
    saveJsonStore();
    res.status(201).json({
      status: 'ok',
      message: 'Usuario creado correctamente. Debe cambiar su contraseña al iniciar sesión.',
      id: nuevo.id,
      temporaryPassword: pwd
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.put('/api/mantenedores/usuarios/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA), async (req, res) => {
  try {
    const store = getStore();
    const u = store.usuarios.find(x => x.id === Number(req.params.id));
    if (!u) return res.status(404).json({ status: 'error', message: 'Usuario no encontrado.' });
    const { nombre, cargo, rol, departamento_id, activo, desbloquear, resetPassword } = req.body || {};
    if (nombre) u.nombre = String(nombre).trim();
    if (cargo !== undefined) u.cargo = String(cargo).trim();
    if (rol) u.rol = rol;
    if (departamento_id !== undefined) u.departamento_id = departamento_id ? Number(departamento_id) : null;
    if (activo !== undefined) u.activo = !!activo;
    if (desbloquear) {
      u.intentos_fallidos = 0;
      u.bloqueado_hasta = null;
    }
    if (resetPassword) {
      const policy = evaluatePasswordPolicy(resetPassword);
      if (!policy.valid) return res.status(400).json({ status: 'error', message: policy.firstError });
      u.password_hash = await bcrypt.hash(String(resetPassword), 10);
      u.debe_cambiar_clave = true;
    }
    saveJsonStore();
    res.json({ status: 'ok', message: 'Usuario actualizado correctamente.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

app.delete('/api/mantenedores/usuarios/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA), (req, res) => {
  const store = getStore();
  const id = Number(req.params.id);
  if (id === req.user.id) {
    return res.status(400).json({ status: 'error', message: 'No puede eliminar su propio usuario en sesión.' });
  }
  const idx = store.usuarios.findIndex(u => u.id === id);
  if (idx === -1) return res.status(404).json({ status: 'error', message: 'Usuario no encontrado.' });
  const tieneHistorial = store.certificados.some(c => c.solicitante_id === id || c.revisor_ppto_id === id || c.aprobador_daf_id === id);
  if (tieneHistorial) {
    return res.status(409).json({
      status: 'error',
      message: 'No se puede eliminar este usuario porque registra solicitudes o aprobaciones de CDP. Edítelo y márquelo como Inactivo.'
    });
  }
  store.usuarios.splice(idx, 1);
  saveJsonStore();
  res.json({ status: 'ok', message: 'Usuario eliminado correctamente.' });
});

// Reseteo criptográfico de contraseña en 1 clic (Admin)
app.post('/api/mantenedores/usuarios/:id/reset-password', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA), async (req, res) => {
  try {
    const store = getStore();
    const u = store.usuarios.find(x => x.id === Number(req.params.id));
    if (!u) return res.status(404).json({ status: 'error', message: 'Usuario no encontrado.' });
    const tempPwd = generateSecurePassword(14);
    u.password_hash = await bcrypt.hash(tempPwd, 12);
    u.debe_cambiar_clave = true;
    u.intentos_fallidos = 0;
    u.bloqueado_hasta = null;
    logSecurityEvent(req, { accion: 'RESET_CLAVE_ADMIN', nivel: 'WARN', detalle: `Contraseña reseteada y cuenta desbloqueada para '${u.username}'.` });
    saveJsonStore();
    res.json({
      status: 'ok',
      temporaryPassword: tempPwd,
      message: `Contraseña temporal generada para '${u.username}'. El usuario deberá cambiarla al iniciar sesión.`
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Auditoría de Seguridad (solo ADMIN_SISTEMA y DAF)
app.get('/api/auditoria', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const limit = Math.min(200, Number(req.query.limit || 100));
  res.json({ status: 'ok', data: (store.audit_logs || []).slice(0, limit) });
});

// ============================================================================
// PRESUPUESTOS, MODIFICACIONES Y KARDEX
// ============================================================================
app.get('/api/presupuestos', authenticateToken, (req, res) => {
  const store = getStore();
  const anio = req.query.anio ? Number(req.query.anio) : null;
  const lineaId = req.query.linea_id ? Number(req.query.linea_id) : null;
  const subtitulo = req.query.subtitulo ? String(req.query.subtitulo) : null;
  const sector = req.query.sector ? String(req.query.sector) : null;

  let list = store.presupuestos.map(enrichPresupuesto);
  if (anio) list = list.filter(p => p.anio === anio);
  if (lineaId) list = list.filter(p => p.linea_financiamiento_id === lineaId);
  if (subtitulo) list = list.filter(p => p.subtitulo === subtitulo);
  if (sector) list = list.filter(p => p.linea_sector === sector);

  list.sort((a, b) => a.linea_nombre.localeCompare(b.linea_nombre) || a.imputacion_codigo.localeCompare(b.imputacion_codigo));
  res.json({ status: 'ok', data: list });
});

app.post('/api/presupuestos', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const { anio, linea_financiamiento_id, imputacion_id, monto_inicial, observacion } = req.body || {};
  const year = Number(anio || store.configuracion.anio_activo || 2027);
  const lid = Number(linea_financiamiento_id);
  const iid = Number(imputacion_id);
  const monto = Number(monto_inicial);

  if (!lid || !iid || isNaN(monto) || monto < 0) {
    return res.status(400).json({ status: 'error', message: 'Año, línea de financiamiento, imputación y monto inicial válido son obligatorios.' });
  }
  if (store.presupuestos.some(p => p.anio === year && p.linea_financiamiento_id === lid && p.imputacion_id === iid)) {
    return res.status(409).json({ status: 'error', message: 'Ya existe una partida presupuestaria para ese Año, Línea e Imputación. Utilice Modificaciones Presupuestarias.' });
  }

  const now = new Date().toISOString();
  const nueva = {
    id: nextId(store.presupuestos),
    anio: year,
    linea_financiamiento_id: lid,
    imputacion_id: iid,
    monto_inicial: monto,
    modificaciones_netas: 0,
    monto_reservado: 0,
    monto_comprometido: 0,
    estado: 'VIGENTE',
    observacion: String(observacion || '').trim(),
    created_at: now,
    updated_at: now
  };
  store.presupuestos.push(nueva);

  store.movimientos_ppto.push({
    id: nextId(store.movimientos_ppto),
    presupuesto_id: nueva.id,
    cdp_id: null,
    tipo_movimiento: 'CARGA_INICIAL',
    monto,
    saldo_resultante: monto,
    usuario_id: req.user.id,
    usuario_nombre: req.user.nombre,
    detalle: observacion || `Carga presupuestaria inicial ${year}`,
    created_at: now
  });

  saveJsonStore();
  res.status(201).json({ status: 'ok', data: enrichPresupuesto(nueva), message: 'Partida presupuestaria registrada.' });
});

app.delete('/api/presupuestos/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const id = Number(req.params.id);
  const idx = store.presupuestos.findIndex(p => p.id === id);
  if (idx === -1) return res.status(404).json({ status: 'error', message: 'Partida presupuestaria no encontrada.' });
  if (store.certificados.some(c => c.presupuesto_id === id)) {
    return res.status(409).json({
      status: 'error',
      message: 'No se puede eliminar esta partida porque ya tiene CDPs asociados.'
    });
  }
  store.presupuestos.splice(idx, 1);
  store.movimientos_ppto = store.movimientos_ppto.filter(m => m.presupuesto_id !== id);
  saveJsonStore();
  res.json({ status: 'ok', message: 'Partida presupuestaria eliminada.' });
});

app.post('/api/presupuestos/:id/modificaciones', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const part = store.presupuestos.find(p => p.id === Number(req.params.id));
  if (!part) return res.status(404).json({ status: 'error', message: 'Partida presupuestaria no encontrada.' });

  const { tipo, monto, documento_respaldo, fecha_modificacion, observacion } = req.body || {};
  const val = Number(monto);
  if (!['AUMENTO', 'DISMINUCION', 'TRASPASO_ENTRADA', 'TRASPASO_SALIDA'].includes(tipo)) {
    return res.status(400).json({ status: 'error', message: 'Tipo de modificación inválido.' });
  }
  if (isNaN(val) || val <= 0) {
    return res.status(400).json({ status: 'error', message: 'El monto debe ser mayor a 0.' });
  }

  const delta = (tipo === 'DISMINUCION' || tipo === 'TRASPASO_SALIDA') ? -val : val;
  const metrics = computePartidaMetrics(part);
  const nuevoVigente = metrics.monto_vigente + delta;
  if (nuevoVigente < metrics.monto_reservado + metrics.monto_comprometido) {
    return res.status(400).json({
      status: 'error',
      message: `No es posible disminuir el presupuesto por debajo de lo ya reservado/comprometido ($${(metrics.monto_reservado + metrics.monto_comprometido).toLocaleString('es-CL')}).`
    });
  }

  const now = new Date().toISOString();
  part.modificaciones_netas = Number(part.modificaciones_netas || 0) + delta;
  part.updated_at = now;

  const mod = {
    id: nextId(store.modificaciones_ppto),
    presupuesto_id: part.id,
    tipo,
    monto: val,
    delta,
    documento_respaldo: String(documento_respaldo || '').trim(),
    fecha_modificacion: fecha_modificacion || now.slice(0, 10),
    observacion: String(observacion || '').trim(),
    usuario_id: req.user.id,
    usuario_nombre: req.user.nombre,
    created_at: now
  };
  store.modificaciones_ppto.push(mod);

  const afterMetrics = computePartidaMetrics(part);
  store.movimientos_ppto.push({
    id: nextId(store.movimientos_ppto),
    presupuesto_id: part.id,
    cdp_id: null,
    tipo_movimiento: 'MODIFICACION',
    monto: delta,
    saldo_resultante: afterMetrics.saldo_disponible,
    usuario_id: req.user.id,
    usuario_nombre: req.user.nombre,
    detalle: `${tipo} (${documento_respaldo || 'Sin decreto'}): ${observacion || 'Modificación presupuestaria'}`,
    created_at: now
  });

  saveJsonStore();
  res.json({ status: 'ok', data: enrichPresupuesto(part), modificacion: mod, message: 'Modificación presupuestaria aplicada.' });
});

app.get('/api/presupuestos/:id/kardex', authenticateToken, (req, res) => {
  const store = getStore();
  const id = Number(req.params.id);
  const part = store.presupuestos.find(p => p.id === id);
  if (!part) return res.status(404).json({ status: 'error', message: 'Partida no encontrada.' });

  const movimientos = store.movimientos_ppto
    .filter(m => m.presupuesto_id === id)
    .sort((a, b) => b.id - a.id);
  const modificaciones = store.modificaciones_ppto
    .filter(m => m.presupuesto_id === id)
    .sort((a, b) => b.id - a.id);

  res.json({
    status: 'ok',
    partida: enrichPresupuesto(part),
    movimientos,
    modificaciones
  });
});

app.get('/api/presupuestos/plantilla-excel', authenticateToken, (_req, res) => {
  const wb = XLSX.utils.book_new();
  const sample = [
    {
      ANIO: 2027,
      CODIGO_LINEA: 'PERCAPITA',
      CODIGO_IMPUTACION: '22-04-001',
      MONTO_INICIAL: 35000000,
      OBSERVACION: 'Materiales de oficina red APS 2027'
    },
    {
      ANIO: 2027,
      CODIGO_LINEA: 'FAEP-27',
      CODIGO_IMPUTACION: '22-06-001',
      MONTO_INICIAL: 90000000,
      OBSERVACION: 'Mantención menor establecimientos FAEP'
    }
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  XLSX.utils.book_append_sheet(wb, ws, 'Presupuesto_CDP');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="plantilla_presupuesto_cdp_2027.xlsx"');
  res.send(buf);
});

app.post('/api/presupuestos/importar-excel', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), uploadMemory.single('archivo'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ status: 'error', message: 'Debe adjuntar un archivo Excel (.xlsx).' });
    const store = getStore();
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
    let creadas = 0;
    let omitidas = 0;
    const errores = [];
    const now = new Date().toISOString();

    rows.forEach((row, idx) => {
      const fila = idx + 2;
      const anio = Number(row.ANIO || store.configuracion.anio_activo || 2027);
      const codLinea = String(row.CODIGO_LINEA || '').trim().toUpperCase();
      const codImp = String(row.CODIGO_IMPUTACION || '').trim();
      const monto = Number(row.MONTO_INICIAL);
      const obs = String(row.OBSERVACION || 'Carga masiva Excel').trim();

      const linea = store.lineas_financiamiento.find(l => l.codigo.toUpperCase() === codLinea);
      const imp = store.imputaciones.find(i => i.codigo_completo === codImp);
      if (!linea) { errores.push(`Fila ${fila}: Línea '${codLinea}' no existe.`); omitidas++; return; }
      if (!imp) { errores.push(`Fila ${fila}: Imputación '${codImp}' no existe.`); omitidas++; return; }
      if (isNaN(monto) || monto < 0) { errores.push(`Fila ${fila}: Monto inválido.`); omitidas++; return; }
      if (store.presupuestos.some(p => p.anio === anio && p.linea_financiamiento_id === linea.id && p.imputacion_id === imp.id)) {
        errores.push(`Fila ${fila}: Ya existe partida ${anio} / ${codLinea} / ${codImp}.`);
        omitidas++;
        return;
      }

      const nueva = {
        id: nextId(store.presupuestos),
        anio,
        linea_financiamiento_id: linea.id,
        imputacion_id: imp.id,
        monto_inicial: monto,
        modificaciones_netas: 0,
        monto_reservado: 0,
        monto_comprometido: 0,
        estado: 'VIGENTE',
        observacion: obs,
        created_at: now,
        updated_at: now
      };
      store.presupuestos.push(nueva);
      store.movimientos_ppto.push({
        id: nextId(store.movimientos_ppto),
        presupuesto_id: nueva.id,
        cdp_id: null,
        tipo_movimiento: 'CARGA_INICIAL',
        monto,
        saldo_resultante: monto,
        usuario_id: req.user.id,
        usuario_nombre: req.user.nombre,
        detalle: `Carga masiva Excel: ${obs}`,
        created_at: now
      });
      creadas++;
    });

    saveJsonStore();
    res.json({ status: 'ok', creadas, omitidas, errores, message: `Importación finalizada: ${creadas} creadas, ${omitidas} omitidas.` });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// ============================================================================
// CERTIFICADOS DE DISPONIBILIDAD PRESUPUESTARIA (CDP)
// ============================================================================
app.get('/api/cdp', authenticateToken, (req, res) => {
  const store = getStore();
  let list = store.certificados.map(enrichCertificado);

  // Control de alcance RBAC: perfil SOLICITANTE solo ve sus solicitudes o las de su Departamento
  if (req.user.rol === ROLES.SOLICITANTE) {
    list = list.filter(
      c => c.solicitante_id === req.user.id || (req.user.departamento_id && c.departamento_id === req.user.departamento_id)
    );
  }

  if (req.query.anio) list = list.filter(c => c.anio === Number(req.query.anio));
  if (req.query.estado) list = list.filter(c => c.estado === String(req.query.estado));
  if (req.query.linea_id) list = list.filter(c => c.linea_financiamiento_id === Number(req.query.linea_id));
  if (req.query.departamento_id) list = list.filter(c => c.departamento_id === Number(req.query.departamento_id));
  if (req.query.subtitulo) list = list.filter(c => c.subtitulo === String(req.query.subtitulo));
  if (req.query.q) {
    const q = String(req.query.q).toLowerCase();
    list = list.filter(c =>
      String(c.nombre_proyecto || '').toLowerCase().includes(q) ||
      String(c.codigo_certificado || '').toLowerCase().includes(q) ||
      String(c.orden_compra || '').toLowerCase().includes(q) ||
      String(c.linea_nombre || '').toLowerCase().includes(q)
    );
  }

  list.sort((a, b) => b.id - a.id);
  res.json({ status: 'ok', data: list });
});

app.get('/api/cdp/:id', authenticateToken, (req, res) => {
  const store = getStore();
  const cdp = store.certificados.find(c => c.id === Number(req.params.id));
  if (!cdp) return res.status(404).json({ status: 'error', message: 'CDP no encontrado.' });
  if (
    req.user.rol === ROLES.SOLICITANTE &&
    cdp.solicitante_id !== req.user.id &&
    (!req.user.departamento_id || cdp.departamento_id !== req.user.departamento_id)
  ) {
    return res.status(403).json({ status: 'error', message: 'No tiene permisos para consultar CDPs de otro departamento.' });
  }
  const historial = store.historial.filter(h => h.cdp_id === cdp.id).sort((a, b) => b.id - a.id);
  const adjuntos = store.adjuntos.filter(a => a.cdp_id === cdp.id);
  res.json({ status: 'ok', data: enrichCertificado(cdp), historial, adjuntos });
});

// Helper interno para congelar emisión oficial CGR IN4/2026
function finalizarEmisionCdp(store, cdp, part, user, firmanteId, observacionDaf) {
  const now = new Date().toISOString();
  const yearKey = String(cdp.anio);
  const nextCorr = Number(store.correlativos[yearKey] || 0) + 1;
  store.correlativos[yearKey] = nextCorr;

  const imp = store.imputaciones.find(i => i.id === cdp.imputacion_id);
  const firmante = store.firmantes.find(f => f.id === Number(firmanteId)) ||
    store.firmantes.find(f => f.es_titular && f.activo) ||
    store.firmantes[0];

  const metricsBefore = computePartidaMetrics(part);
  // Snapshot CGR exacto al momento de emisión
  const snapshotTotal = metricsBefore.monto_vigente;
  const snapshotCompPrevio = metricsBefore.monto_comprometido;
  const montoActo = Number(cdp.monto_solicitado);
  const snapshotSaldoFinal = snapshotTotal - snapshotCompPrevio - montoActo;

  // Pasar de reservado a comprometido (si venía de reserva) o comprometer directo
  if (cdp.estado === 'INGRESADO' || cdp.estado === 'ACEPTADO_PPTO') {
    part.monto_reservado = Math.max(0, Number(part.monto_reservado || 0) - montoActo);
  }
  part.monto_comprometido = Number(part.monto_comprometido || 0) + montoActo;
  part.updated_at = now;

  cdp.numero_correlativo = nextCorr;
  cdp.codigo_certificado = `CDP-${cdp.anio}-${String(nextCorr).padStart(4, '0')}`;
  cdp.codigo_verificacion = generateVerificationCode(cdp.anio, nextCorr);
  cdp.snapshot_monto_total = snapshotTotal;
  cdp.snapshot_comprometido_previo = snapshotCompPrevio;
  cdp.snapshot_monto_acto = montoActo;
  cdp.snapshot_saldo_final = snapshotSaldoFinal;
  cdp.snapshot_imputacion_texto = imp
    ? `Subtítulo ${imp.subtitulo} · Ítem ${imp.item}${imp.asignacion ? ` · Asignación ${imp.asignacion}` : ''}${imp.subasignacion ? ` · Subasig. ${imp.subasignacion}` : ''} (${imp.codigo_completo} — ${imp.nombre})`
    : '';
  cdp.snapshot_entidad_nombre = store.configuracion.nombre_entidad;
  cdp.snapshot_entidad_id_estado = store.configuracion.codigo_estado_id;
  cdp.firmante_id = firmante?.id || null;
  cdp.snapshot_firmante_nombre = firmante?.nombre_completo || user.nombre;
  cdp.snapshot_firmante_cargo = firmante?.cargo || user.cargo || 'Director de Administración y Finanzas';
  cdp.snapshot_firmante_calidad = firmante?.calidad_juridica || 'PLANTA';

  cdp.estado = 'APROBADO_DAF';
  cdp.aprobador_daf_id = user.id;
  cdp.fecha_emision = now;
  cdp.observacion_daf = observacionDaf || 'Aprobado y emitido conforme a Instructivo CGR N° IN4/2026.';

  const metricsAfter = computePartidaMetrics(part);
  store.movimientos_ppto.push({
    id: nextId(store.movimientos_ppto),
    presupuesto_id: part.id,
    cdp_id: cdp.id,
    tipo_movimiento: 'COMPROMISO',
    monto: -montoActo,
    saldo_resultante: metricsAfter.saldo_disponible,
    usuario_id: user.id,
    usuario_nombre: user.nombre,
    detalle: `Emisión oficial ${cdp.codigo_certificado} — ${cdp.nombre_proyecto}`,
    created_at: now
  });
}

// Crear solicitud de CDP (o emisión directa para DAF / ADMIN_SISTEMA)
app.post('/api/cdp', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO, ROLES.SOLICITANTE), (req, res) => {
  const store = getStore();
  const {
    presupuesto_id,
    departamento_id,
    nombre_proyecto,
    monto_solicitado,
    glosa,
    informacion_adicional,
    tipo_codigo_inversion,
    codigo_inversion,
    compromisos_futuros,
    emitir_directo,
    firmante_id,
    pac_item_id
  } = req.body || {};

  const part = store.presupuestos.find(p => p.id === Number(presupuesto_id));
  if (!part) return res.status(404).json({ status: 'error', message: 'Partida presupuestaria no encontrada.' });
  if (part.estado !== 'VIGENTE') return res.status(400).json({ status: 'error', message: 'La partida presupuestaria no está vigente.' });

  const monto = Number(monto_solicitado);
  if (!nombre_proyecto || String(nombre_proyecto).trim().length < 4) {
    return res.status(400).json({ status: 'error', message: 'Debe ingresar el nombre del proyecto, bien o servicio.' });
  }
  if (isNaN(monto) || monto <= 0) {
    return res.status(400).json({ status: 'error', message: 'El monto solicitado debe ser mayor a $0.' });
  }

  const metrics = computePartidaMetrics(part);
  if (monto > metrics.saldo_disponible) {
    return res.status(400).json({
      status: 'error',
      message: `Saldo presupuestario insuficiente. Disponible: $${metrics.saldo_disponible.toLocaleString('es-CL')} · Solicitado: $${monto.toLocaleString('es-CL')}.`
    });
  }

  const imp = store.imputaciones.find(i => i.id === part.imputacion_id);
  const isSub31 = imp?.subtitulo === '31';
  if (isSub31 && (!codigo_inversion || !String(codigo_inversion).trim())) {
    return res.status(400).json({
      status: 'error',
      message: 'Para Subtítulo 31 (Iniciativas de Inversión) es obligatorio indicar el Código BIP o INI (CGR IN4/2026).'
    });
  }

  const futurosArr = Array.isArray(compromisos_futuros)
    ? compromisos_futuros
        .map(f => ({ anio: Number(f.anio), monto: Number(f.monto || 0) }))
        .filter(f => f.anio > part.anio && f.monto > 0)
    : [];
  const totalFuturos = futurosArr.reduce((acc, f) => acc + f.monto, 0);

  const canDirect = emitir_directo && [ROLES.ADMIN_SISTEMA, ROLES.DAF].includes(req.user.rol);
  const now = new Date().toISOString();

  const pacItem = pac_item_id ? (store.pac_items || []).find(x => x.id === Number(pac_item_id)) : null;

  const nuevo = {
    id: nextId(store.certificados),
    anio: part.anio,
    numero_correlativo: null,
    codigo_certificado: null,
    codigo_verificacion: null,
    formato_cgr: isSub31 ? 'SUBTITULO_31' : 'SUBTITULO_22_24_33',
    presupuesto_id: part.id,
    linea_financiamiento_id: part.linea_financiamiento_id,
    imputacion_id: part.imputacion_id,
    departamento_id: Number(departamento_id || req.user.departamento_id || 1),
    pac_item_id: pacItem ? pacItem.id : null,
    pac_linea: pacItem ? pacItem.linea_pac : null,
    nombre_proyecto: String(nombre_proyecto).trim(),
    monto_solicitado: monto,
    glosa: String(glosa || '').trim(),
    informacion_adicional: String(informacion_adicional || '').trim(),
    orden_compra: '',
    monto_oc: null,
    tipo_codigo_inversion: isSub31 ? (tipo_codigo_inversion === 'BIP' ? 'BIP' : 'INI') : null,
    codigo_inversion: isSub31 ? String(codigo_inversion).trim().toUpperCase() : null,
    monto_maximo_anio: isSub31 ? monto : null,
    compromisos_futuros_json: futurosArr,
    total_compromisos_futuros: totalFuturos,
    snapshot_monto_total: null,
    snapshot_comprometido_previo: null,
    snapshot_monto_acto: null,
    snapshot_saldo_final: null,
    snapshot_imputacion_texto: null,
    snapshot_entidad_nombre: null,
    snapshot_entidad_id_estado: null,
    firmante_id: null,
    snapshot_firmante_nombre: null,
    snapshot_firmante_cargo: null,
    snapshot_firmante_calidad: null,
    estado: 'INGRESADO',
    solicitante_id: req.user.id,
    fecha_solicitud: now,
    revisor_ppto_id: null,
    fecha_revision_ppto: null,
    observacion_ppto: '',
    aprobador_daf_id: null,
    fecha_emision: null,
    observacion_daf: '',
    motivo_anulacion: '',
    anulado_por_id: null,
    fecha_anulacion: null
  };

  store.certificados.push(nuevo);

  if (canDirect) {
    finalizarEmisionCdp(store, nuevo, part, req.user, firmante_id, 'Emisión directa autorizada DAF.');
    store.historial.push({
      id: nextId(store.historial),
      cdp_id: nuevo.id,
      estado_anterior: null,
      estado_nuevo: 'APROBADO_DAF',
      usuario_id: req.user.id,
      usuario_nombre: req.user.nombre,
      observacion: `Emisión directa ${nuevo.codigo_certificado}`,
      created_at: now
    });
  } else {
    // Reserva inmediata de saldo al solicitar (en INGRESADO)
    part.monto_reservado = Number(part.monto_reservado || 0) + monto;
    part.updated_at = now;
    const afterMetrics = computePartidaMetrics(part);

    store.movimientos_ppto.push({
      id: nextId(store.movimientos_ppto),
      presupuesto_id: part.id,
      cdp_id: nuevo.id,
      tipo_movimiento: 'RESERVA',
      monto: -monto,
      saldo_resultante: afterMetrics.saldo_disponible,
      usuario_id: req.user.id,
      usuario_nombre: req.user.nombre,
      detalle: `Reserva solicitud CDP #${nuevo.id} — ${nuevo.nombre_proyecto}`,
      created_at: now
    });

    store.historial.push({
      id: nextId(store.historial),
      cdp_id: nuevo.id,
      estado_anterior: null,
      estado_nuevo: 'INGRESADO',
      usuario_id: req.user.id,
      usuario_nombre: req.user.nombre,
      observacion: 'Solicitud ingresada con reserva automática de saldo presupuestario.',
      created_at: now
    });
  }

  saveJsonStore();
  const enrichedNew = enrichCertificado(nuevo);
  notifyWorkflowEvent(canDirect ? 'APROBADO_DAF' : 'INGRESADO', enrichedNew, req.user.nombre);
  res.status(201).json({
    status: 'ok',
    data: enrichedNew,
    message: canDirect
      ? `Certificado ${nuevo.codigo_certificado} emitido oficialmente.`
      : `Solicitud CDP #${nuevo.id} ingresada, saldo reservado y notificada a Presupuesto.`
  });
});

// Revisión Área Presupuesto (INGRESADO -> ACEPTADO_PPTO | OBSERVADO_PPTO | RECHAZADO_PPTO)
app.put('/api/cdp/:id/revisar-ppto', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.PRESUPUESTO, ROLES.DAF), (req, res) => {
  const store = getStore();
  const cdp = store.certificados.find(c => c.id === Number(req.params.id));
  if (!cdp) return res.status(404).json({ status: 'error', message: 'CDP no encontrado.' });
  if (cdp.estado !== 'INGRESADO') {
    return res.status(400).json({ status: 'error', message: `Solo se pueden revisar solicitudes en estado INGRESADO (actual: ${cdp.estado}).` });
  }

  const { accion, observacion } = req.body || {};
  if (!['ACEPTAR', 'OBSERVAR', 'RECHAZAR'].includes(accion)) {
    return res.status(400).json({ status: 'error', message: 'Acción inválida (use ACEPTAR, OBSERVAR o RECHAZAR).' });
  }
  if ((accion === 'RECHAZAR' || accion === 'OBSERVAR') && (!observacion || !String(observacion).trim())) {
    return res.status(400).json({ status: 'error', message: 'Debe ingresar la observación o motivo.' });
  }

  const now = new Date().toISOString();
  const part = store.presupuestos.find(p => p.id === cdp.presupuesto_id);
  const estadoAnterior = cdp.estado;

  cdp.revisor_ppto_id = req.user.id;
  cdp.fecha_revision_ppto = now;
  cdp.observacion_ppto = String(observacion || '').trim();

  if (accion === 'ACEPTAR') {
    cdp.estado = 'ACEPTADO_PPTO';
  } else {
    cdp.estado = accion === 'OBSERVAR' ? 'OBSERVADO_PPTO' : 'RECHAZADO_PPTO';
    if (part) {
      part.monto_reservado = Math.max(0, Number(part.monto_reservado || 0) - Number(cdp.monto_solicitado));
      part.updated_at = now;
      const afterMetrics = computePartidaMetrics(part);
      store.movimientos_ppto.push({
        id: nextId(store.movimientos_ppto),
        presupuesto_id: part.id,
        cdp_id: cdp.id,
        tipo_movimiento: 'LIBERACION_RESERVA',
        monto: Number(cdp.monto_solicitado),
        saldo_resultante: afterMetrics.saldo_disponible,
        usuario_id: req.user.id,
        usuario_nombre: req.user.nombre,
        detalle: `Liberación de reserva por ${accion === 'OBSERVAR' ? 'devolución con observaciones' : 'rechazo definitivo'} Presupuesto CDP #${cdp.id}: ${cdp.observacion_ppto}`,
        created_at: now
      });
    }
  }

  store.historial.push({
    id: nextId(store.historial),
    cdp_id: cdp.id,
    estado_anterior: estadoAnterior,
    estado_nuevo: cdp.estado,
    usuario_id: req.user.id,
    usuario_nombre: req.user.nombre,
    observacion: cdp.observacion_ppto || (accion === 'ACEPTAR' ? 'Visado conforme por Área Presupuesto.' : 'Rechazado por Presupuesto.'),
    created_at: now
  });

  saveJsonStore();
  const enriched = enrichCertificado(cdp);
  notifyWorkflowEvent(cdp.estado, enriched, req.user.nombre, cdp.observacion_ppto);
  res.json({
    status: 'ok',
    data: enriched,
    message:
      accion === 'ACEPTAR'
        ? 'CDP visado por Presupuesto y notificado a DAF.'
        : accion === 'OBSERVAR'
        ? 'CDP devuelto con observaciones al solicitante (puede corregirlo y reenviarlo).'
        : 'CDP rechazado definitivamente y saldo liberado.'
  });
});

// Aprobación y Emisión DAF (ACEPTADO_PPTO | INGRESADO -> APROBADO_DAF | OBSERVADO_DAF | RECHAZADO_DAF)
app.put('/api/cdp/:id/aprobar-daf', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const cdp = store.certificados.find(c => c.id === Number(req.params.id));
  if (!cdp) return res.status(404).json({ status: 'error', message: 'CDP no encontrado.' });
  if (!['ACEPTADO_PPTO', 'INGRESADO'].includes(cdp.estado)) {
    return res.status(400).json({ status: 'error', message: `Estado no válido para aprobación DAF (actual: ${cdp.estado}).` });
  }

  const { accion, observacion, firmante_id } = req.body || {};
  if (!['APROBAR', 'OBSERVAR', 'RECHAZAR'].includes(accion)) {
    return res.status(400).json({ status: 'error', message: 'Acción inválida (use APROBAR, OBSERVAR o RECHAZAR).' });
  }
  if ((accion === 'RECHAZAR' || accion === 'OBSERVAR') && (!observacion || !String(observacion).trim())) {
    return res.status(400).json({ status: 'error', message: 'Debe ingresar la observación o motivo DAF.' });
  }

  const now = new Date().toISOString();
  const part = store.presupuestos.find(p => p.id === cdp.presupuesto_id);
  const estadoAnterior = cdp.estado;

  if (accion === 'APROBAR') {
    if (!part) return res.status(404).json({ status: 'error', message: 'Partida presupuestaria asociada no encontrada.' });
    finalizarEmisionCdp(store, cdp, part, req.user, firmante_id, String(observacion || '').trim());
  } else {
    cdp.estado = accion === 'OBSERVAR' ? 'OBSERVADO_DAF' : 'RECHAZADO_DAF';
    cdp.aprobador_daf_id = req.user.id;
    cdp.observacion_daf = String(observacion || '').trim();
    if (part) {
      part.monto_reservado = Math.max(0, Number(part.monto_reservado || 0) - Number(cdp.monto_solicitado));
      part.updated_at = now;
      const afterMetrics = computePartidaMetrics(part);
      store.movimientos_ppto.push({
        id: nextId(store.movimientos_ppto),
        presupuesto_id: part.id,
        cdp_id: cdp.id,
        tipo_movimiento: 'LIBERACION_RESERVA',
        monto: Number(cdp.monto_solicitado),
        saldo_resultante: afterMetrics.saldo_disponible,
        usuario_id: req.user.id,
        usuario_nombre: req.user.nombre,
        detalle: `Liberación de reserva por ${accion === 'OBSERVAR' ? 'devolución con observaciones' : 'rechazo definitivo'} DAF CDP #${cdp.id}: ${cdp.observacion_daf}`,
        created_at: now
      });
    }
  }

  store.historial.push({
    id: nextId(store.historial),
    cdp_id: cdp.id,
    estado_anterior: estadoAnterior,
    estado_nuevo: cdp.estado,
    usuario_id: req.user.id,
    usuario_nombre: req.user.nombre,
    observacion: cdp.observacion_daf,
    created_at: now
  });

  saveJsonStore();
  const enriched = enrichCertificado(cdp);
  notifyWorkflowEvent(cdp.estado, enriched, req.user.nombre, cdp.observacion_daf);
  res.json({
    status: 'ok',
    data: enriched,
    message:
      accion === 'APROBAR'
        ? `Certificado ${cdp.codigo_certificado} aprobado, emitido y notificado a la unidad requirente.`
        : accion === 'OBSERVAR'
        ? 'Solicitud devuelta por DAF con observaciones para corrección.'
        : 'Solicitud rechazada definitivamente por DAF y saldo liberado.'
  });
});

// Corregir y Reenviar CDP Observado (OBSERVADO_PPTO | OBSERVADO_DAF -> INGRESADO)
app.put('/api/cdp/:id/reenviar', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO, ROLES.SOLICITANTE), (req, res) => {
  const store = getStore();
  const cdp = store.certificados.find(c => c.id === Number(req.params.id));
  if (!cdp) return res.status(404).json({ status: 'error', message: 'CDP no encontrado.' });
  if (!['OBSERVADO_PPTO', 'OBSERVADO_DAF'].includes(cdp.estado)) {
    return res.status(400).json({ status: 'error', message: 'Solo se pueden corregir y reenviar solicitudes devueltas con observaciones.' });
  }
  if (req.user.rol === ROLES.SOLICITANTE && cdp.solicitante_id !== req.user.id && cdp.departamento_id !== req.user.departamento_id) {
    return res.status(403).json({ status: 'error', message: 'No tiene permisos para modificar esta solicitud.' });
  }

  const { nombre_proyecto, monto_solicitado, glosa, informacion_adicional } = req.body || {};
  const monto = Number(monto_solicitado ?? cdp.monto_solicitado);
  if (isNaN(monto) || monto <= 0) {
    return res.status(400).json({ status: 'error', message: 'El monto debe ser mayor a $0.' });
  }

  const part = store.presupuestos.find(p => p.id === cdp.presupuesto_id);
  if (!part) return res.status(404).json({ status: 'error', message: 'Partida presupuestaria no encontrada.' });
  const metrics = computePartidaMetrics(part);
  if (monto > metrics.saldo_disponible) {
    return res.status(400).json({
      status: 'error',
      message: `Saldo presupuestario insuficiente. Disponible: $${metrics.saldo_disponible.toLocaleString('es-CL')}.`
    });
  }

  const now = new Date().toISOString();
  const estadoAnterior = cdp.estado;
  if (nombre_proyecto && String(nombre_proyecto).trim()) cdp.nombre_proyecto = String(nombre_proyecto).trim();
  cdp.monto_solicitado = monto;
  if (glosa !== undefined) cdp.glosa = String(glosa).trim();
  if (informacion_adicional !== undefined) cdp.informacion_adicional = String(informacion_adicional).trim();
  cdp.estado = 'INGRESADO';

  // Volver a reservar el nuevo monto
  part.monto_reservado = Number(part.monto_reservado || 0) + monto;
  part.updated_at = now;
  const afterMetrics = computePartidaMetrics(part);

  store.movimientos_ppto.push({
    id: nextId(store.movimientos_ppto),
    presupuesto_id: part.id,
    cdp_id: cdp.id,
    tipo_movimiento: 'RESERVA',
    monto: -monto,
    saldo_resultante: afterMetrics.saldo_disponible,
    usuario_id: req.user.id,
    usuario_nombre: req.user.nombre,
    detalle: `Re-reserva por corrección y reenvío CDP #${cdp.id}`,
    created_at: now
  });

  store.historial.push({
    id: nextId(store.historial),
    cdp_id: cdp.id,
    estado_anterior: estadoAnterior,
    estado_nuevo: 'INGRESADO',
    usuario_id: req.user.id,
    usuario_nombre: req.user.nombre,
    observacion: 'Solicitud corregida y reenviada a revisión de Presupuesto.',
    created_at: now
  });

  saveJsonStore();
  const enriched = enrichCertificado(cdp);
  notifyWorkflowEvent('REENVIADO', enriched, req.user.nombre);
  res.json({ status: 'ok', data: enriched, message: `Solicitud #${cdp.id} corregida, saldo reservado y notificada nuevamente a Presupuesto.` });
});

// Anular CDP emitido (APROBADO_DAF -> ANULADO, devuelve saldo sin reutilizar correlativo)
app.put('/api/cdp/:id/anular', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF), (req, res) => {
  const store = getStore();
  const cdp = store.certificados.find(c => c.id === Number(req.params.id));
  if (!cdp) return res.status(404).json({ status: 'error', message: 'CDP no encontrado.' });
  if (cdp.estado !== 'APROBADO_DAF') {
    return res.status(400).json({ status: 'error', message: 'Solo se pueden anular certificados en estado APROBADO_DAF.' });
  }
  const { motivo } = req.body || {};
  if (!motivo || String(motivo).trim().length < 5) {
    return res.status(400).json({ status: 'error', message: 'Debe indicar un motivo detallado para anular el certificado.' });
  }

  const now = new Date().toISOString();
  const part = store.presupuestos.find(p => p.id === cdp.presupuesto_id);

  cdp.estado = 'ANULADO';
  cdp.motivo_anulacion = String(motivo).trim();
  cdp.anulado_por_id = req.user.id;
  cdp.fecha_anulacion = now;

  if (part) {
    part.monto_comprometido = Math.max(0, Number(part.monto_comprometido || 0) - Number(cdp.monto_solicitado));
    part.updated_at = now;
    const afterMetrics = computePartidaMetrics(part);
    store.movimientos_ppto.push({
      id: nextId(store.movimientos_ppto),
      presupuesto_id: part.id,
      cdp_id: cdp.id,
      tipo_movimiento: 'ANULACION_COMPROMISO',
      monto: Number(cdp.monto_solicitado),
      saldo_resultante: afterMetrics.saldo_disponible,
      usuario_id: req.user.id,
      usuario_nombre: req.user.nombre,
      detalle: `Reverso por anulación ${cdp.codigo_certificado}: ${cdp.motivo_anulacion}`,
      created_at: now
    });
  }

  store.historial.push({
    id: nextId(store.historial),
    cdp_id: cdp.id,
    estado_anterior: 'APROBADO_DAF',
    estado_nuevo: 'ANULADO',
    usuario_id: req.user.id,
    usuario_nombre: req.user.nombre,
    observacion: `Anulado: ${cdp.motivo_anulacion}`,
    created_at: now
  });

  saveJsonStore();
  const enrichedAnul = enrichCertificado(cdp);
  notifyWorkflowEvent('ANULADO', enrichedAnul, req.user.nombre, cdp.motivo_anulacion);
  res.json({ status: 'ok', data: enrichedAnul, message: `Certificado ${cdp.codigo_certificado} anulado y saldo devuelto.` });
});

// Vincular Orden de Compra
app.put('/api/cdp/:id/orden-compra', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO, ROLES.SOLICITANTE), (req, res) => {
  const store = getStore();
  const cdp = store.certificados.find(c => c.id === Number(req.params.id));
  if (!cdp) return res.status(404).json({ status: 'error', message: 'CDP no encontrado.' });
  if (cdp.estado !== 'APROBADO_DAF') {
    return res.status(400).json({ status: 'error', message: 'Solo se puede vincular OC a un CDP aprobado.' });
  }
  const { orden_compra, monto_oc } = req.body || {};
  cdp.orden_compra = String(orden_compra || '').trim();
  cdp.monto_oc = monto_oc ? Number(monto_oc) : null;
  saveJsonStore();
  res.json({ status: 'ok', data: enrichCertificado(cdp), message: 'Orden de Compra vinculada al CDP.' });
});

// Adjuntos de respaldo
app.post('/api/cdp/:id/adjuntos', authenticateToken, uploadDisk.single('archivo'), (req, res) => {
  const store = getStore();
  const cdp = store.certificados.find(c => c.id === Number(req.params.id));
  if (!cdp) return res.status(404).json({ status: 'error', message: 'CDP no encontrado.' });
  if (!req.file) return res.status(400).json({ status: 'error', message: 'Debe seleccionar un archivo.' });

  const adj = {
    id: nextId(store.adjuntos),
    cdp_id: cdp.id,
    nombre_original: req.file.originalname,
    nombre_archivo: req.file.filename,
    mime_type: req.file.mimetype,
    tamano: req.file.size,
    usuario_id: req.user.id,
    usuario_nombre: req.user.nombre,
    created_at: new Date().toISOString()
  };
  store.adjuntos.push(adj);
  saveJsonStore();
  res.status(201).json({ status: 'ok', data: adj, message: 'Documento de respaldo adjuntado.' });
});

app.get('/api/cdp/:id/adjuntos/:adjId', authenticateToken, (req, res) => {
  const store = getStore();
  const adj = store.adjuntos.find(a => a.id === Number(req.params.adjId) && a.cdp_id === Number(req.params.id));
  if (!adj) return res.status(404).json({ status: 'error', message: 'Adjunto no encontrado.' });
  const filePath = path.join(UPLOADS_DIR, adj.nombre_archivo);
  if (!fs.existsSync(filePath)) return res.status(404).json({ status: 'error', message: 'Archivo físico no encontrado.' });
  res.download(filePath, adj.nombre_original);
});

// Descarga PDF Oficial CGR IN4/2026
app.get('/api/cdp/:id/pdf', authenticateToken, async (req, res) => {
  try {
    const store = getStore();
    const cdp = store.certificados.find(c => c.id === Number(req.params.id));
    if (!cdp) return res.status(404).json({ status: 'error', message: 'CDP no encontrado.' });
    if (!['APROBADO_DAF', 'ANULADO'].includes(cdp.estado)) {
      return res.status(400).json({ status: 'error', message: 'El certificado oficial solo está disponible una vez aprobado por DAF.' });
    }
    const enriched = enrichCertificado(cdp);
    const pdfBuf = await generateCdpPdfBuffer(enriched, store.configuracion);
    const filename = `${enriched.codigo_certificado || `CDP_${enriched.id}`}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(pdfBuf);
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Reporte Excel consolidado
app.get('/api/reportes/exportar-excel', authenticateToken, (req, res) => {
  const store = getStore();
  const anio = Number(req.query.anio || store.configuracion.anio_activo || 2027);
  const partidas = store.presupuestos.filter(p => p.anio === anio).map(enrichPresupuesto);
  const cdps = store.certificados.filter(c => c.anio === anio).map(enrichCertificado);

  const wb = XLSX.utils.book_new();
  const wsPpto = XLSX.utils.json_to_sheet(
    partidas.map(p => ({
      AÑO: p.anio,
      SECTOR: p.linea_sector,
      CODIGO_LINEA: p.linea_codigo,
      LINEA_FINANCIAMIENTO: p.linea_nombre,
      SUBTITULO: p.subtitulo,
      IMPUTACION: p.imputacion_codigo,
      NOMBRE_IMPUTACION: p.imputacion_nombre,
      PRESUPUESTO_INICIAL: p.monto_inicial,
      MODIFICACIONES: p.modificaciones_netas,
      PRESUPUESTO_VIGENTE: p.monto_vigente,
      RESERVADO: p.monto_reservado,
      COMPROMETIDO: p.monto_comprometido,
      SALDO_DISPONIBLE: p.saldo_disponible,
      EJECUCION_PCT: p.porcentaje_ejecucion
    }))
  );
  const wsCdp = XLSX.utils.json_to_sheet(
    cdps.map(c => ({
      CORRELATIVO: c.numero_correlativo || '',
      CODIGO_CDP: c.codigo_certificado || `SOL-${c.id}`,
      AÑO: c.anio,
      FORMATO_CGR: c.formato_cgr,
      ESTADO: c.estado,
      FECHA_EMISION: c.fecha_emision ? c.fecha_emision.slice(0, 10) : '',
      DEPARTAMENTO: c.departamento_nombre,
      LINEA_FINANCIAMIENTO: c.linea_nombre,
      IMPUTACION: c.imputacion_codigo,
      PROYECTO_CONCEPTO: c.nombre_proyecto,
      MONTO_CDP: c.monto_solicitado,
      SALDO_FINAL_EMISION: c.snapshot_saldo_final ?? '',
      CODIGO_BIP_INI: c.codigo_inversion ? `${c.tipo_codigo_inversion} ${c.codigo_inversion}` : '',
      COMPROMISOS_FUTUROS: c.total_compromisos_futuros || 0,
      ORDEN_COMPRA: c.orden_compra || '',
      FIRMANTE: c.snapshot_firmante_nombre || ''
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsPpto, `Presupuesto_${anio}`);
  XLSX.utils.book_append_sheet(wb, wsCdp, `Certificados_CDP_${anio}`);
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="Reporte_CDP_CMDS_${anio}.xlsx"`);
  res.send(buf);
});

// ============================================================================
// PLAN ANUAL DE COMPRAS (PAC) — REFERENCIA E IMPORTADOR MERCADO PÚBLICO
// ============================================================================
app.get('/api/pac', authenticateToken, (req, res) => {
  const store = getStore();
  const anio = Number(req.query.anio || store.configuracion.anio_activo || 2027);
  let list = (store.pac_items || []).filter(i => i.anio === anio && i.activo).map(enrichPacItem);

  const resumen = {
    totalItems: list.length,
    totalMontoPac: list.reduce((a, x) => a + Number(x.monto_estimado || 0), 0),
    totalEmitido: list.reduce((a, x) => a + Number(x.monto_emitido_cdp || 0), 0),
    totalReservado: list.reduce((a, x) => a + Number(x.monto_reservado_cdp || 0), 0),
    itemsConCdp: list.filter(x => x.cdp_count > 0).length,
    totalSub22: list.filter(x => x.subtitulo === '22').reduce((a, x) => a + Number(x.monto_estimado || 0), 0),
    totalSub29: list.filter(x => x.subtitulo === '29').reduce((a, x) => a + Number(x.monto_estimado || 0), 0)
  };

  if (req.query.subtitulo) list = list.filter(x => x.subtitulo === String(req.query.subtitulo));
  if (req.query.linea_id) list = list.filter(x => x.linea_financiamiento_id === Number(req.query.linea_id));
  if (req.query.tipo_compra) list = list.filter(x => x.tipo_compra === String(req.query.tipo_compra));
  if (req.query.estado_cdp === 'CON_CDP') list = list.filter(x => x.cdp_count > 0);
  if (req.query.estado_cdp === 'SIN_CDP') list = list.filter(x => x.cdp_count === 0);
  if (req.query.q) {
    const q = String(req.query.q).toLowerCase();
    list = list.filter(x =>
      String(x.producto_servicio || '').toLowerCase().includes(q) ||
      String(x.imputacion_codigo || '').toLowerCase().includes(q) ||
      String(x.imputacion_nombre || '').toLowerCase().includes(q) ||
      String(x.linea_pac || '').includes(q)
    );
  }

  list.sort((a, b) => a.linea_pac - b.linea_pac);
  res.json({ status: 'ok', anio, resumen, data: list });
});

app.post('/api/pac', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  if (!Array.isArray(store.pac_items)) store.pac_items = [];
  const { anio, linea_pac, producto_servicio, imputacion_codigo, linea_financiamiento_id, monto_estimado, cantidad, cantidad_oc, tipo_compra, comentario } = req.body || {};
  const year = Number(anio || store.configuracion.anio_activo || 2027);
  if (!producto_servicio || !String(producto_servicio).trim() || !imputacion_codigo) {
    return res.status(400).json({ status: 'error', message: 'Producto/Servicio y Asignación Presupuestaria son obligatorios.' });
  }
  const imp = store.imputaciones.find(i => i.codigo_completo === String(imputacion_codigo).trim());
  const existingYear = store.pac_items.filter(x => x.anio === year);
  const nextLinea = linea_pac ? Number(linea_pac) : (existingYear.length === 0 ? 1 : Math.max(...existingYear.map(x => Number(x.linea_pac || 0))) + 1);

  const nuevo = {
    id: nextId(store.pac_items),
    anio: year,
    linea_pac: nextLinea,
    producto_servicio: String(producto_servicio).trim(),
    cantidad: Number(cantidad || 1),
    monto_estimado: Number(monto_estimado || 0),
    cantidad_oc: Number(cantidad_oc || 1),
    imputacion_codigo: imp ? imp.codigo_completo : String(imputacion_codigo).trim(),
    imputacion_nombre: imp ? imp.nombre : '',
    subtitulo: imp ? imp.subtitulo : String(imputacion_codigo).split('-')[0] || '',
    cod_gasto_mp: imp?.cod_gasto_mp || null,
    linea_financiamiento_id: linea_financiamiento_id ? Number(linea_financiamiento_id) : inferLineaIdForPacItem({ producto_servicio, imputacion_nombre: imp?.nombre || '' }, store.lineas_financiamiento),
    tipo_compra: String(tipo_compra || 'Procedimiento concursal').trim(),
    cod_tipo_compra: tipo_compra === 'Procedimientos especiales de contratación' ? 6 : 4,
    comentario: String(comentario || '').trim(),
    activo: true
  };
  store.pac_items.push(nuevo);
  saveJsonStore();
  res.status(201).json({ status: 'ok', data: enrichPacItem(nuevo), message: `Línea PAC #${nuevo.linea_pac} creada correctamente.` });
});

app.put('/api/pac/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const item = (store.pac_items || []).find(x => x.id === Number(req.params.id));
  if (!item) return res.status(404).json({ status: 'error', message: 'Línea PAC no encontrada.' });

  const { linea_pac, producto_servicio, imputacion_codigo, linea_financiamiento_id, monto_estimado, cantidad, cantidad_oc, tipo_compra, comentario } = req.body || {};
  if (linea_pac !== undefined && Number(linea_pac) > 0) item.linea_pac = Number(linea_pac);
  if (producto_servicio !== undefined && String(producto_servicio).trim()) item.producto_servicio = String(producto_servicio).trim();
  if (linea_financiamiento_id !== undefined && Number(linea_financiamiento_id) > 0) item.linea_financiamiento_id = Number(linea_financiamiento_id);
  if (monto_estimado !== undefined && !isNaN(Number(monto_estimado))) item.monto_estimado = Number(monto_estimado);
  if (cantidad !== undefined && Number(cantidad) > 0) item.cantidad = Number(cantidad);
  if (cantidad_oc !== undefined && Number(cantidad_oc) > 0) item.cantidad_oc = Number(cantidad_oc);
  if (tipo_compra !== undefined) {
    item.tipo_compra = String(tipo_compra).trim();
    item.cod_tipo_compra = item.tipo_compra === 'Procedimientos especiales de contratación' ? 6 : 4;
  }
  if (comentario !== undefined) item.comentario = String(comentario).trim();
  if (imputacion_codigo !== undefined && String(imputacion_codigo).trim()) {
    const imp = store.imputaciones.find(i => i.codigo_completo === String(imputacion_codigo).trim());
    item.imputacion_codigo = imp ? imp.codigo_completo : String(imputacion_codigo).trim();
    item.imputacion_nombre = imp ? imp.nombre : item.imputacion_nombre;
    item.subtitulo = imp ? imp.subtitulo : String(imputacion_codigo).split('-')[0] || item.subtitulo;
    item.cod_gasto_mp = imp?.cod_gasto_mp ?? item.cod_gasto_mp;
  }

  saveJsonStore();
  res.json({ status: 'ok', data: enrichPacItem(item), message: `Línea PAC #${item.linea_pac} actualizada.` });
});

app.delete('/api/pac/:id', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const id = Number(req.params.id);
  const idx = (store.pac_items || []).findIndex(x => x.id === id);
  if (idx === -1) return res.status(404).json({ status: 'error', message: 'Línea PAC no encontrada.' });
  if (store.certificados.some(c => c.pac_item_id === id)) {
    return res.status(409).json({
      status: 'error',
      message: 'No se puede eliminar esta línea PAC porque ya tiene CDPs asociados.'
    });
  }
  store.pac_items.splice(idx, 1);
  saveJsonStore();
  res.json({ status: 'ok', message: 'Línea PAC eliminada correctamente.' });
});

// Sincronizar PAC -> Presupuesto Anual (agrupado por Línea de Financiamiento + Asignación Presupuestaria)
app.post('/api/pac/sincronizar-presupuesto', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), (req, res) => {
  const store = getStore();
  const anio = Number(req.body?.anio || store.configuracion.anio_activo || 2027);
  const reemplazarSinCdp = req.body?.reemplazar_sin_cdp !== false;

  const pacYear = (store.pac_items || []).filter(i => i.anio === anio && i.activo);
  if (pacYear.length === 0) {
    return res.status(400).json({ status: 'error', message: `No existen líneas PAC activas para el año ${anio}.` });
  }

  // Agrupar montos del PAC por (linea_financiamiento_id + imputacion_id)
  const grupos = new Map();
  for (const item of pacYear) {
    const lid = Number(item.linea_financiamiento_id || inferLineaIdForPacItem(item, store.lineas_financiamiento));
    const imp = store.imputaciones.find(i => i.codigo_completo === item.imputacion_codigo);
    if (!imp || !lid) continue;
    const key = `${lid}_${imp.id}`;
    if (!grupos.has(key)) {
      grupos.set(key, {
        linea_financiamiento_id: lid,
        imputacion_id: imp.id,
        monto: 0,
        count: 0
      });
    }
    const g = grupos.get(key);
    g.monto += Number(item.monto_estimado || 0);
    g.count += 1;
  }

  // Si se solicita reemplazar partidas sin CDPs emitidos/reservados que ya no están en el PAC
  if (reemplazarSinCdp) {
    const keptIds = new Set();
    store.presupuestos = store.presupuestos.filter(p => {
      if (p.anio !== anio) return true;
      const tieneCdp = store.certificados.some(c => c.presupuesto_id === p.id);
      if (tieneCdp) {
        keptIds.add(p.id);
        return true;
      }
      const key = `${p.linea_financiamiento_id}_${p.imputacion_id}`;
      if (grupos.has(key)) {
        keptIds.add(p.id);
        return true;
      }
      return false;
    });
    store.movimientos_ppto = store.movimientos_ppto.filter(m => {
      const exists = store.presupuestos.some(p => p.id === m.presupuesto_id);
      return exists;
    });
  }

  const now = new Date().toISOString();
  let creadas = 0;
  let actualizadas = 0;

  for (const g of grupos.values()) {
    const existing = store.presupuestos.find(
      p => p.anio === anio && p.linea_financiamiento_id === g.linea_financiamiento_id && p.imputacion_id === g.imputacion_id
    );
    if (!existing) {
      const nueva = {
        id: nextId(store.presupuestos),
        anio,
        linea_financiamiento_id: g.linea_financiamiento_id,
        imputacion_id: g.imputacion_id,
        monto_inicial: g.monto,
        modificaciones_netas: 0,
        monto_reservado: 0,
        monto_comprometido: 0,
        estado: 'VIGENTE',
        observacion: `Sincronizado desde PAC ${anio} (${g.count} ${g.count === 1 ? 'línea' : 'líneas'})`,
        created_at: now,
        updated_at: now
      };
      store.presupuestos.push(nueva);
      store.movimientos_ppto.push({
        id: nextId(store.movimientos_ppto),
        presupuesto_id: nueva.id,
        cdp_id: null,
        tipo_movimiento: 'CARGA_INICIAL',
        monto: g.monto,
        saldo_resultante: g.monto,
        usuario_id: req.user.id,
        usuario_nombre: req.user.nombre,
        detalle: `Sincronización PAC ${anio} (${g.count} líneas)`,
        created_at: now
      });
      creadas++;
    } else {
      const comprometidoYReservado = Number(existing.monto_comprometido || 0) + Number(existing.monto_reservado || 0);
      const nuevoInicial = Math.max(g.monto, comprometidoYReservado);
      if (existing.monto_inicial !== nuevoInicial || existing.modificaciones_netas !== 0) {
        const diff = nuevoInicial - (Number(existing.monto_inicial || 0) + Number(existing.modificaciones_netas || 0));
        existing.monto_inicial = nuevoInicial;
        existing.modificaciones_netas = 0;
        existing.observacion = `Sincronizado desde PAC ${anio} (${g.count} ${g.count === 1 ? 'línea' : 'líneas'})`;
        existing.updated_at = now;
        const mAfter = computePartidaMetrics(existing);
        store.movimientos_ppto.push({
          id: nextId(store.movimientos_ppto),
          presupuesto_id: existing.id,
          cdp_id: null,
          tipo_movimiento: 'MODIFICACION',
          monto: diff,
          saldo_resultante: mAfter.saldo_disponible,
          usuario_id: req.user.id,
          usuario_nombre: req.user.nombre,
          detalle: `Actualización por sincronización PAC ${anio}`,
          created_at: now
        });
        actualizadas++;
      }
    }
  }

  saveJsonStore();
  const totalVigente = store.presupuestos
    .filter(p => p.anio === anio)
    .reduce((acc, p) => acc + computePartidaMetrics(p).monto_vigente, 0);

  res.json({
    status: 'ok',
    creadas,
    actualizadas,
    totalPartidas: store.presupuestos.filter(p => p.anio === anio).length,
    totalVigente,
    message: `Presupuesto ${anio} sincronizado con PAC: ${creadas} partidas creadas, ${actualizadas} actualizadas (Total Vigente: $${totalVigente.toLocaleString('es-CL')}).`
  });
});

app.post('/api/pac/importar-excel', authenticateToken, requireRoles(ROLES.ADMIN_SISTEMA, ROLES.DAF, ROLES.PRESUPUESTO), uploadMemory.single('archivo'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ status: 'error', message: 'Debe adjuntar el archivo Excel PAC (.xlsx).' });
    const store = getStore();
    const anio = Number(req.body?.anio || store.configuracion.anio_activo || 2027);
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });

    // Detectar automáticamente la hoja que contiene "Producto o Servicio" y "Asignación Presupuestaria"
    let targetRows = [];
    for (const sheetName of wb.SheetNames) {
      const candidate = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
      if (candidate.length > 0 && 'Producto o Servicio' in candidate[0] && 'Asignación Presupuestaria' in candidate[0]) {
        targetRows = candidate;
        break;
      }
    }
    if (targetRows.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'No se encontró una hoja con columnas "Producto o Servicio" y "Asignación Presupuestaria" (formato PlanillaCargaMasiva PAC).'
      });
    }

    if (!Array.isArray(store.pac_items)) store.pac_items = [];
    // Reemplazar ítems PAC del año importado (manteniendo años anteriores)
    store.pac_items = store.pac_items.filter(x => x.anio !== anio);

    let cargados = 0;
    let nuevasImputaciones = 0;

    for (const r of targetRows) {
      const prod = String(r['Producto o Servicio'] || '').trim();
      if (!prod) continue;
      const lineaPac = Number(r['Línea'] || cargados + 1);
      const asigRaw = String(r['Asignación Presupuestaria'] || '').trim();
      const m = asigRaw.match(/^\[([^\]]+)\]\s*(.*)$/);
      const codigo = m ? m[1].trim() : '';
      const nombreImp = m ? m[2].trim() : asigRaw;
      const parts = codigo.split('-');
      const subtitulo = parts[0] || '';
      const item = parts[1] || '';
      const asignacion = parts[2] || '';
      const subasignacion = parts[3] || '';
      const codGastoMp = r['Cód. Gasto Presupuestario'] ? Number(r['Cód. Gasto Presupuestario']) : null;

      if (codigo && !store.imputaciones.some(i => i.codigo_completo === codigo)) {
        store.imputaciones.push({
          id: nextId(store.imputaciones),
          subtitulo,
          item,
          asignacion,
          subasignacion,
          codigo_completo: codigo,
          nombre: nombreImp,
          cod_gasto_mp: codGastoMp,
          activo: true
        });
        nuevasImputaciones++;
      }

      const codLineaExcel = String(r['CODIGO_LINEA'] || r['Línea de Financiamiento'] || '').trim().toUpperCase();
      const lineaExcel = codLineaExcel
        ? store.lineas_financiamiento.find(l => l.codigo.toUpperCase() === codLineaExcel || l.nombre.toUpperCase() === codLineaExcel)
        : null;

      store.pac_items.push({
        id: nextId(store.pac_items),
        anio,
        linea_pac: lineaPac,
        producto_servicio: prod,
        cantidad: Number(r['Cantidad'] || 1),
        monto_estimado: Number(r['Monto'] || 0),
        cantidad_oc: Number(r['Cantidad OC'] || 1),
        imputacion_codigo: codigo,
        imputacion_nombre: nombreImp,
        subtitulo,
        cod_gasto_mp: codGastoMp,
        linea_financiamiento_id: lineaExcel ? lineaExcel.id : inferLineaIdForPacItem({ producto_servicio: prod, imputacion_nombre: nombreImp }, store.lineas_financiamiento),
        tipo_compra: String(r['Tipo compra'] || '').trim(),
        cod_tipo_compra: r['Cód. tipo compra'] ? Number(r['Cód. tipo compra']) : null,
        comentario: String(r['Comentario'] || '').trim(),
        activo: true
      });
      cargados++;
    }

    saveJsonStore();
    res.json({
      status: 'ok',
      cargados,
      nuevasImputaciones,
      message: `PAC ${anio} importado: ${cargados} ítems cargados y ${nuevasImputaciones} asignaciones agregadas al clasificador.`
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// ============================================================================
// SERVIR FRONTEND COMPILADO (SPA)
// ============================================================================
const PUBLIC_DIR = path.join(__dirname, 'public');
if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR, { dotfiles: 'allow' }));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile('index.html', { root: PUBLIC_DIR, dotfiles: 'allow' });
  });
}

// ============================================================================
// ARRANQUE
// ============================================================================
initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 Sistema CDP-2027 CMDS operativo en http://localhost:${PORT} (Modo BD: ${getDbMode()})`);
    });
  })
  .catch(err => {
    console.error('Error fatal al iniciar CDP-2027:', err);
    process.exit(1);
  });
