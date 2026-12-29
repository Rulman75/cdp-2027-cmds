const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool, Client, types } = require('pg');
const bcrypt = require('bcryptjs');

types.setTypeParser(20, val => (val === null ? null : parseInt(val, 10)));
types.setTypeParser(1700, val => (val === null ? null : Number(val)));

const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const PAC_SEED_PATH = path.join(__dirname, 'seeds', 'pac_2027_seed.json');

function loadPacSeed() {
  try {
    if (fs.existsSync(PAC_SEED_PATH)) {
      return JSON.parse(fs.readFileSync(PAC_SEED_PATH, 'utf8'));
    }
  } catch (err) {
    console.warn('No se pudo leer pac_2027_seed.json:', err.message);
  }
  return { imputaciones: [], pacItems: [] };
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// ============================================================================
// SEMILLAS INSTITUCIONALES CMDS ANTOFAGASTA
// ============================================================================
const DEFAULT_CONFIG = {
  id: 1,
  nombre_entidad: 'CORPORACIÓN MUNICIPAL DE DESARROLLO SOCIAL DE ANTOFAGASTA',
  codigo_estado_id: 'CMDS-ANT-001',
  url_codificador: 'https://codificador.digital.gob.cl/',
  direccion_pie: 'Av. Argentina 1595, Antofagasta',
  fono_pie: '55 2 517700',
  sitio_web: 'www.cmds.cl',
  anio_activo: 2027,
  smtp_enabled: false,
  smtp_host: 'smtp.office365.com',
  smtp_port: 587,
  smtp_secure: false,
  smtp_user: 'notificaciones.daf@cmds.cl',
  smtp_pass: '',
  correo_presupuesto: 'presupuesto@cmds.cl',
  correo_daf: 'daf@cmds.cl'
};

const INITIAL_FIRMANTES = [
  {
    id: 1,
    rut: '12.345.678-9',
    nombre_completo: 'SUAN DAHMEN HAYASHIDA',
    cargo: 'Director de Administración y Finanzas',
    calidad_juridica: 'PLANTA',
    decreto_delegacion: 'Resolución Exenta DAF N° 01/2026',
    es_titular: true,
    activo: true
  },
  {
    id: 2,
    rut: '14.987.654-3',
    nombre_completo: 'JEFE(A) UNIDAD DE PRESUPUESTO',
    cargo: 'Jefe de Presupuesto y Control Financiero (S)',
    calidad_juridica: 'CONTRATA',
    decreto_delegacion: 'Resolución Exenta DAF N° 02/2026',
    es_titular: false,
    activo: true
  }
];

const INITIAL_DEPARTAMENTOS = [
  { id: 1, codigo: 'DAF', nombre: 'DIRECCIÓN ADMINISTRACIÓN Y FINANZAS', sector: 'ADMINISTRACION', jefe_nombre: 'Suan Dahmen Hayashida', correo: 'daf@cmds.cl', activo: true },
  { id: 2, codigo: 'INF', nombre: 'DEPARTAMENTO DE INFORMÁTICA', sector: 'ADMINISTRACION', jefe_nombre: 'Jefatura TI CMDS', correo: 'informatica@cmds.cl', activo: true },
  { id: 3, codigo: 'ABA', nombre: 'DEPARTAMENTO DE ABASTECIMIENTO', sector: 'ADMINISTRACION', jefe_nombre: 'Jefatura Abastecimiento', correo: 'abastecimiento@cmds.cl', activo: true },
  { id: 4, codigo: 'LIC', nombre: 'DEPARTAMENTO DE LICITACIONES', sector: 'ADMINISTRACION', jefe_nombre: 'Jefatura Licitaciones', correo: 'licitaciones@cmds.cl', activo: true },
  { id: 5, codigo: 'OBR', nombre: 'DIRECCIÓN DE OBRAS Y PLANIFICACIÓN', sector: 'ADMINISTRACION', jefe_nombre: 'Dirección de Obras', correo: 'obras@cmds.cl', activo: true },
  { id: 6, codigo: 'JUR', nombre: 'DEPARTAMENTO JURÍDICA', sector: 'ADMINISTRACION', jefe_nombre: 'Asesoría Jurídica', correo: 'juridica@cmds.cl', activo: true },
  { id: 7, codigo: 'RRHH', nombre: 'DIRECCIÓN RECURSOS HUMANOS', sector: 'ADMINISTRACION', jefe_nombre: 'Dirección RRHH', correo: 'rrhh@cmds.cl', activo: true },
  { id: 8, codigo: 'DSAL', nombre: 'DIRECCIÓN DE SALUD', sector: 'SALUD', jefe_nombre: 'Dirección de Salud', correo: 'salud@cmds-salud.cl', activo: true },
  { id: 11, codigo: 'CNOR', nombre: 'CESFAM NORTE', sector: 'SALUD', jefe_nombre: 'Dirección CESFAM Norte', correo: 'cesfam.norte@cmds-salud.cl', activo: true },
  { id: 12, codigo: 'CCOR', nombre: 'CESFAM CENTRAL ORIENTE', sector: 'SALUD', jefe_nombre: 'Dirección CESFAM Central Oriente', correo: 'cesfam.centraloriente@cmds-salud.cl', activo: true },
  { id: 13, codigo: 'CREN', nombre: 'CESFAM ANTONIO RENDIC', sector: 'SALUD', jefe_nombre: 'Dirección CESFAM Rendic', correo: 'cesfam.rendic@cmds-salud.cl', activo: true },
  { id: 14, codigo: 'CVAL', nombre: 'CESFAM VALDIVIESO', sector: 'SALUD', jefe_nombre: 'Dirección CESFAM Valdivieso', correo: 'cesfam.valdivieso@cmds-salud.cl', activo: true },
  { id: 15, codigo: 'DROG', nombre: 'DROGUERÍA DE SALUD', sector: 'SALUD', jefe_nombre: 'Jefatura Droguería', correo: 'drogueria@cmds-salud.cl', activo: true },
  { id: 16, codigo: 'FARM', nombre: 'FARMACIA COMUNAL', sector: 'SALUD', jefe_nombre: 'Jefatura Farmacia Comunal', correo: 'farmacia@cmds-salud.cl', activo: true },
  { id: 17, codigo: 'SSGG', nombre: 'DEPARTAMENTO SERVICIOS GENERALES', sector: 'ADMINISTRACION', jefe_nombre: 'Servicios Generales', correo: 'ssgg@cmds.cl', activo: true },
  { id: 18, codigo: 'OFPA', nombre: 'OFICINA DE PARTES', sector: 'ADMINISTRACION', jefe_nombre: 'Oficina de Partes', correo: 'partes@cmds.cl', activo: true }
];

const INITIAL_LINEAS = [
  { id: 1, codigo: 'PERCAPITA', nombre: 'PERCÁPITA SALUD APS', sector: 'SALUD', descripcion: 'Financiamiento basal Atención Primaria de Salud (Ley 19.378).', activo: true },
  { id: 2, codigo: 'TMUN-SAL', nombre: 'TRANSFERENCIA MUNICIPAL SALUD', sector: 'SALUD', descripcion: 'Aporte municipal directo para operación y mejoras red APS.', activo: true },
  { id: 7, codigo: 'CONV-FOFAR', nombre: 'CONVENIO FOFAR', sector: 'SALUD', descripcion: 'Fondo de Farmacia para enfermedades crónicas APS.', activo: true },
  { id: 8, codigo: 'CONV-RES', nombre: 'CONVENIO RESOLUTIVIDAD APS', sector: 'SALUD', descripcion: 'Programa de Resolutividad en Atención Primaria.', activo: true },
  { id: 9, codigo: 'CONV-SAPU', nombre: 'CONVENIO SAPU / SAR', sector: 'SALUD', descripcion: 'Servicios de Atención Primaria de Urgencia.', activo: true },
  { id: 10, codigo: 'FONDOS-PROP', nombre: 'FONDOS PROPIOS ADMINISTRACIÓN CENTRAL', sector: 'ADMINISTRACION', descripcion: 'Presupuesto operativo Casa Central y unidades de apoyo.', activo: true },
  { id: 11, codigo: 'INV-FNDR', nombre: 'INICIATIVAS DE INVERSIÓN / FNDR', sector: 'TRANSVERSAL', descripcion: 'Proyectos de inversión infraestructura y equipamiento (Subtítulo 31).', activo: true },
  { id: 13, codigo: 'CONVENIOS-APS', nombre: 'CONVENIOS PROGRAMAS DE SALUD (MINSAL)', sector: 'SALUD', descripcion: 'Convenios y programas reforzamiento Atención Primaria de Salud.', activo: true }
];

const INITIAL_IMPUTACIONES = [
  // Subtítulo 22 — Bienes y servicios de consumo
  { id: 1, subtitulo: '22', item: '01', asignacion: '001', subasignacion: '', codigo_completo: '22-01-001', nombre: 'Alimentos y Bebidas para Personas', activo: true },
  { id: 2, subtitulo: '22', item: '02', asignacion: '002', subasignacion: '', codigo_completo: '22-02-002', nombre: 'Vestuario, Accesorios y Prendas Diversas', activo: true },
  { id: 3, subtitulo: '22', item: '04', asignacion: '001', subasignacion: '', codigo_completo: '22-04-001', nombre: 'Materiales de Oficina', activo: true },
  { id: 4, subtitulo: '22', item: '04', asignacion: '004', subasignacion: '', codigo_completo: '22-04-004', nombre: 'Productos Farmacéuticos', activo: true },
  { id: 5, subtitulo: '22', item: '04', asignacion: '005', subasignacion: '', codigo_completo: '22-04-005', nombre: 'Materiales y Útiles Quirúrgicos', activo: true },
  { id: 6, subtitulo: '22', item: '04', asignacion: '009', subasignacion: '', codigo_completo: '22-04-009', nombre: 'Insumos, Repuestos y Accesorios Computacionales', activo: true },
  { id: 7, subtitulo: '22', item: '06', asignacion: '001', subasignacion: '', codigo_completo: '22-06-001', nombre: 'Mantenimiento y Reparación de Edificaciones', activo: true },
  { id: 8, subtitulo: '22', item: '06', asignacion: '007', subasignacion: '', codigo_completo: '22-06-007', nombre: 'Mantenimiento y Reparación de Equipos Informáticos', activo: true },
  { id: 9, subtitulo: '22', item: '08', asignacion: '001', subasignacion: '', codigo_completo: '22-08-001', nombre: 'Servicios de Aseo', activo: true },
  { id: 10, subtitulo: '22', item: '08', asignacion: '002', subasignacion: '', codigo_completo: '22-08-002', nombre: 'Servicios de Vigilancia', activo: true },
  { id: 11, subtitulo: '22', item: '11', asignacion: '002', subasignacion: '', codigo_completo: '22-11-002', nombre: 'Cursos de Capacitación', activo: true },
  { id: 12, subtitulo: '22', item: '11', asignacion: '999', subasignacion: '', codigo_completo: '22-11-999', nombre: 'Otros Servicios Técnicos y Profesionales', activo: true },
  // Subtítulo 24 — Transferencias corrientes
  { id: 13, subtitulo: '24', item: '01', asignacion: '001', subasignacion: '', codigo_completo: '24-01-001', nombre: 'Transferencias Corrientes al Sector Privado', activo: true },
  { id: 14, subtitulo: '24', item: '01', asignacion: '008', subasignacion: '', codigo_completo: '24-01-008', nombre: 'Premios y Otros Beneficios Corrientes', activo: true },
  // Subtítulo 31 — Iniciativas de Inversión
  { id: 15, subtitulo: '31', item: '01', asignacion: '002', subasignacion: '', codigo_completo: '31-01-002', nombre: 'Estudios Básicos — Consultorías de Inversión', activo: true },
  { id: 16, subtitulo: '31', item: '02', asignacion: '004', subasignacion: '', codigo_completo: '31-02-004', nombre: 'Proyectos — Obras Civiles', activo: true },
  { id: 17, subtitulo: '31', item: '02', asignacion: '005', subasignacion: '', codigo_completo: '31-02-005', nombre: 'Proyectos — Equipamiento', activo: true },
  // Subtítulo 33 — Transferencias de Capital
  { id: 18, subtitulo: '33', item: '01', asignacion: '001', subasignacion: '', codigo_completo: '33-01-001', nombre: 'Transferencias de Capital al Sector Privado', activo: true },
  { id: 19, subtitulo: '33', item: '03', asignacion: '001', subasignacion: '', codigo_completo: '33-03-001', nombre: 'Transferencias de Capital a Otras Entidades Públicas', activo: true }
];

function buildInitialStore() {
  const defaultHash = bcrypt.hashSync('CmdsCdp#2027!', 10);
  const now = new Date().toISOString();

  const presupuestos = [
    { id: 1, anio: 2027, linea_financiamiento_id: 1, imputacion_id: 4, monto_inicial: 450000000, modificaciones_netas: 0, monto_reservado: 0, monto_comprometido: 0, estado: 'VIGENTE', observacion: 'Presupuesto anual medicamentos red APS 2027', created_at: now, updated_at: now },
    { id: 2, anio: 2027, linea_financiamiento_id: 1, imputacion_id: 5, monto_inicial: 220000000, modificaciones_netas: 0, monto_reservado: 0, monto_comprometido: 0, estado: 'VIGENTE', observacion: 'Insumos clínicos y quirúrgicos CESFAM', created_at: now, updated_at: now },
    { id: 3, anio: 2027, linea_financiamiento_id: 2, imputacion_id: 7, monto_inicial: 180000000, modificaciones_netas: 0, monto_reservado: 0, monto_comprometido: 0, estado: 'VIGENTE', observacion: 'Mantención y reparaciones centros de salud', created_at: now, updated_at: now },
    { id: 4, anio: 2027, linea_financiamiento_id: 10, imputacion_id: 6, monto_inicial: 95000000, modificaciones_netas: 0, monto_reservado: 0, monto_comprometido: 0, estado: 'VIGENTE', observacion: 'Equipamiento e insumos TI Casa Central', created_at: now, updated_at: now },
    { id: 5, anio: 2027, linea_financiamiento_id: 10, imputacion_id: 12, monto_inicial: 120000000, modificaciones_netas: 0, monto_reservado: 0, monto_comprometido: 0, estado: 'VIGENTE', observacion: 'Servicios técnicos y licenciamiento corporativo', created_at: now, updated_at: now },
    { id: 8, anio: 2027, linea_financiamiento_id: 11, imputacion_id: 16, monto_inicial: 650000000, modificaciones_netas: 0, monto_reservado: 0, monto_comprometido: 0, estado: 'VIGENTE', observacion: 'Iniciativas de inversión en infraestructura (Subtítulo 31)', created_at: now, updated_at: now },
    { id: 9, anio: 2027, linea_financiamiento_id: 11, imputacion_id: 18, monto_inicial: 110000000, modificaciones_netas: 0, monto_reservado: 0, monto_comprometido: 0, estado: 'VIGENTE', observacion: 'Transferencias de capital convenios de infraestructura (Subtítulo 33)', created_at: now, updated_at: now }
  ];

  const movimientos = presupuestos.map((p, idx) => ({
    id: idx + 1,
    presupuesto_id: p.id,
    cdp_id: null,
    tipo_movimiento: 'CARGA_INICIAL',
    monto: p.monto_inicial,
    saldo_resultante: p.monto_inicial,
    usuario_id: 1,
    usuario_nombre: 'Administrador Global CMDS',
    detalle: `Carga presupuestaria inicial ejercicio ${p.anio}`,
    created_at: now
  }));

  const usuarios = [
    { id: 1, username: 'admin', email: 'rhormazabal@cmds.cl', rut: '10633447', nombre: 'Administrador Global CMDS', cargo: 'Administrador de Sistemas TI', departamento_id: 2, password_hash: defaultHash, rol: 'ADMIN_SISTEMA', debe_cambiar_clave: false, intentos_fallidos: 0, bloqueado_hasta: null, activo: true, created_at: now },
    { id: 2, username: 'daf', email: 'daf@cmds.cl', rut: '12345678', nombre: 'Suan Dahmen Hayashida', cargo: 'Director de Administración y Finanzas', departamento_id: 1, password_hash: defaultHash, rol: 'DAF', debe_cambiar_clave: false, intentos_fallidos: 0, bloqueado_hasta: null, activo: true, created_at: now },
    { id: 3, username: 'presupuesto', email: 'presupuesto@cmds.cl', rut: '14987654', nombre: 'Analista Presupuesto DAF', cargo: 'Encargado Control Presupuestario', departamento_id: 1, password_hash: defaultHash, rol: 'PRESUPUESTO', debe_cambiar_clave: false, intentos_fallidos: 0, bloqueado_hasta: null, activo: true, created_at: now },
    { id: 4, username: 'funcionario', email: 'funcionario@cmds.cl', rut: '16543210', nombre: 'Funcionario Solicitante CMDS', cargo: 'Profesional Unidad Solicitante', departamento_id: 2, password_hash: defaultHash, rol: 'SOLICITANTE', debe_cambiar_clave: false, intentos_fallidos: 0, bloqueado_hasta: null, activo: true, created_at: now },
    { id: 5, username: 'auditor', email: 'auditor@cmds.cl', rut: '11222333', nombre: 'Auditor Control Interno', cargo: 'Auditor Corporativo', departamento_id: 1, password_hash: defaultHash, rol: 'VISUALIZADOR', debe_cambiar_clave: false, intentos_fallidos: 0, bloqueado_hasta: null, activo: true, created_at: now }
  ];

  return {
    configuracion: DEFAULT_CONFIG,
    firmantes: INITIAL_FIRMANTES,
    departamentos: INITIAL_DEPARTAMENTOS,
    lineas_financiamiento: INITIAL_LINEAS,
    imputaciones: INITIAL_IMPUTACIONES,
    presupuestos,
    modificaciones_ppto: [],
    movimientos_ppto: movimientos,
    certificados: [],
    historial: [],
    adjuntos: [],
    pac_items: [],
    audit_logs: [],
    notificaciones: [],
    usuarios,
    correlativos: {} // { "2027": 0 }
  };
}

function inferLineaIdForPacItem(item, lineas) {
  const txt = `${item.producto_servicio || ''} ${item.imputacion_nombre || ''}`.toLowerCase();
  const byCod = cod => lineas.find(l => l.codigo === cod)?.id;

  if (txt.includes('fofar')) return byCod('CONV-FOFAR') || byCod('CONVENIOS-APS') || lineas[0]?.id;
  if (txt.includes('sapu') || txt.includes('sar ')) return byCod('CONV-SAPU') || byCod('CONVENIOS-APS') || lineas[0]?.id;
  if (txt.includes('resolutividad')) return byCod('CONV-RES') || byCod('CONVENIOS-APS') || lineas[0]?.id;
  if (txt.includes('convenio')) return byCod('CONVENIOS-APS') || byCod('CONV-RES') || lineas[0]?.id;
  if (
    txt.includes('casa central') ||
    txt.includes('administraci') ||
    txt.includes('informatic') ||
    txt.includes('informátic') ||
    txt.includes('software') ||
    txt.includes('sistema') ||
    txt.includes('plataforma') ||
    txt.includes('computacional')
  ) {
    return byCod('FONDOS-PROP') || lineas[0]?.id;
  }
  if (
    txt.includes('edificaci') ||
    txt.includes('obra') ||
    txt.includes('mantenci') ||
    txt.includes('reparaci') ||
    txt.includes('arriendo de edificio')
  ) {
    return byCod('TMUN-SAL') || byCod('PERCAPITA') || lineas[0]?.id;
  }
  return byCod('PERCAPITA') || lineas[0]?.id;
}

function syncPacSeedIntoStore(targetStore) {
  const seed = loadPacSeed();
  let changed = false;

  if (!Array.isArray(targetStore.pac_items)) {
    targetStore.pac_items = [];
    changed = true;
  }

  // Asegurar línea CONVENIOS-APS para convenios de salud
  if (!targetStore.lineas_financiamiento.some(l => l.codigo === 'CONVENIOS-APS')) {
    targetStore.lineas_financiamiento.push({
      id: nextId(targetStore.lineas_financiamiento),
      codigo: 'CONVENIOS-APS',
      nombre: 'CONVENIOS PROGRAMAS DE SALUD (MINSAL)',
      sector: 'SALUD',
      descripcion: 'Convenios y programas reforzamiento Atención Primaria de Salud.',
      activo: true
    });
    changed = true;
  }

  // Fusionar las 51 asignaciones reales (Subtítulos 22 y 29) sin perder IDs existentes
  for (const imp of seed.imputaciones || []) {
    const existing = targetStore.imputaciones.find(i => i.codigo_completo === imp.codigo_completo);
    if (!existing) {
      targetStore.imputaciones.push({
        id: nextId(targetStore.imputaciones),
        ...imp
      });
      changed = true;
    } else if (!existing.cod_gasto_mp && imp.cod_gasto_mp) {
      existing.cod_gasto_mp = imp.cod_gasto_mp;
      changed = true;
    }
  }

  // Sembrar las 135 líneas del PAC 2027 si aún no existen
  if (targetStore.pac_items.length === 0 && (seed.pacItems || []).length > 0) {
    targetStore.pac_items = seed.pacItems.map((item, idx) => ({
      id: idx + 1,
      ...item,
      linea_financiamiento_id: inferLineaIdForPacItem(item, targetStore.lineas_financiamiento)
    }));
    changed = true;
  }

  // Asignar línea pre-clasificada a cualquier ítem PAC existente que aún no tenga línea
  for (const pac of targetStore.pac_items) {
    if (!pac.linea_financiamiento_id) {
      pac.linea_financiamiento_id = inferLineaIdForPacItem(pac, targetStore.lineas_financiamiento);
      changed = true;
    }
  }

  // Depurar sector EDUCACION (traspaso SLEP: solo ADMINISTRACION, SALUD y TRANSVERSAL)
  const eduLineaIds = new Set(
    (targetStore.lineas_financiamiento || [])
      .filter(l => String(l.sector || '').toUpperCase() === 'EDUCACION')
      .map(l => l.id)
  );
  if (eduLineaIds.size > 0) {
    // Quitar partidas sin CDPs asociadas a líneas de Educación
    const beforePpto = targetStore.presupuestos.length;
    targetStore.presupuestos = targetStore.presupuestos.filter(p => {
      if (!eduLineaIds.has(p.linea_financiamiento_id)) return true;
      const tieneCdp = targetStore.certificados.some(c => c.presupuesto_id === p.id);
      return tieneCdp;
    });
    if (targetStore.presupuestos.length !== beforePpto) changed = true;

    const beforeLin = targetStore.lineas_financiamiento.length;
    targetStore.lineas_financiamiento = targetStore.lineas_financiamiento.filter(l => !eduLineaIds.has(l.id));
    if (targetStore.lineas_financiamiento.length !== beforeLin) changed = true;
  }

  const beforeDep = (targetStore.departamentos || []).length;
  targetStore.departamentos = (targetStore.departamentos || []).filter(d => {
    if (String(d.sector || '').toUpperCase() !== 'EDUCACION') return true;
    return targetStore.certificados.some(c => c.departamento_id === d.id) || targetStore.usuarios.some(u => u.departamento_id === d.id);
  });
  if (targetStore.departamentos.length !== beforeDep) changed = true;

  return changed;
}

// ============================================================================
// MOTOR DE PERSISTENCIA (JSON LOCAL + SINCRONIZACIÓN OPCIONAL POSTGRESQL 18.6)
// ============================================================================
let store = null;
let pgPool = null;
let dbMode = 'JSON_LOCAL';

function loadJsonStore() {
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      store = JSON.parse(raw);
      if (!store.correlativos) store.correlativos = {};
      if (!store.adjuntos) store.adjuntos = [];
      if (!Array.isArray(store.audit_logs)) store.audit_logs = [];
      if (!Array.isArray(store.notificaciones)) store.notificaciones = [];
      if (syncPacSeedIntoStore(store)) {
        saveJsonStore();
      }
      return store;
    } catch (err) {
      console.error('Error leyendo store.json, regenerando semilla:', err.message);
    }
  }
  store = buildInitialStore();
  syncPacSeedIntoStore(store);
  saveJsonStore();
  return store;
}

let pgPersistTimer = null;
let pgPersistInFlight = false;

function getPgConfig(overrideDb) {
  return {
    host: process.env.PGHOST || process.env.PG_HOST || '192.168.30.47',
    port: Number(process.env.PGPORT || process.env.PG_PORT || 5432),
    database: overrideDb || process.env.PGDATABASE || process.env.PG_DB || 'bd_cdp_cmds',
    user: process.env.PGUSER || process.env.PG_USER || 'cmds_admin',
    password: process.env.PGPASSWORD || process.env.PG_PASS || '',
    ssl: String(process.env.PGSSL || '').toLowerCase() === 'true' ? { rejectUnauthorized: false } : false,
    connectionTimeoutMillis: 4000
  };
}

function saveJsonStore() {
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);

  // Persistir en PostgreSQL centralizado (192.168.30.47) cuando esté activo
  if (pgPool && dbMode === 'POSTGRESQL_18') {
    schedulePgPersist();
  }
}

function schedulePgPersist() {
  if (pgPersistTimer) clearTimeout(pgPersistTimer);
  pgPersistTimer = setTimeout(() => {
    persistStoreToPostgres().catch(err => {
      console.error('⚠️ Error sincronizando cambios a PostgreSQL:', err.message);
    });
  }, 150);
}

async function persistStoreToPostgres() {
  if (!pgPool || !store || pgPersistInFlight) return;
  pgPersistInFlight = true;
  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');
    // 1. Estado atómico completo (garantiza recuperación exacta sin pérdida)
    await client.query(
      `INSERT INTO cdp_app_state (id, payload, updated_at)
       VALUES (1, $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      [JSON.stringify(store)]
    );

    // 2. Sincronizar tablas relacionales principales para consultas SQL / BI / auditoría
    const cfg = store.configuracion || DEFAULT_CONFIG;
    await client.query(
      `INSERT INTO cdp_configuracion_institucional (id, nombre_entidad, codigo_estado_id, url_codificador, direccion_pie, fono_pie, sitio_web, anio_activo)
       VALUES (1, $1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         nombre_entidad = EXCLUDED.nombre_entidad,
         codigo_estado_id = EXCLUDED.codigo_estado_id,
         url_codificador = EXCLUDED.url_codificador,
         direccion_pie = EXCLUDED.direccion_pie,
         fono_pie = EXCLUDED.fono_pie,
         sitio_web = EXCLUDED.sitio_web,
         anio_activo = EXCLUDED.anio_activo`,
      [cfg.nombre_entidad, cfg.codigo_estado_id, cfg.url_codificador || '', cfg.direccion_pie || '', cfg.fono_pie || '', cfg.sitio_web || '', Number(cfg.anio_activo || 2027)]
    );

    // Refrescar tablas relacionales en orden de dependencias
    await client.query('DELETE FROM cdp_historial');
    await client.query('DELETE FROM cdp_movimientos_ppto');
    await client.query('DELETE FROM cdp_modificaciones_ppto');
    await client.query('DELETE FROM cdp_certificados');
    await client.query('DELETE FROM cdp_presupuestos');
    await client.query('DELETE FROM cdp_pac_items');
    await client.query('DELETE FROM cdp_imputaciones');
    await client.query('DELETE FROM cdp_lineas_financiamiento');
    await client.query('DELETE FROM cdp_departamentos');
    await client.query('DELETE FROM cdp_firmantes');
    await client.query('DELETE FROM cdp_usuarios');

    for (const f of store.firmantes || []) {
      await client.query(
        `INSERT INTO cdp_firmantes (id, rut, nombre_completo, cargo, calidad_juridica, decreto_delegacion, es_titular, activo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [f.id, f.rut || '', f.nombre_completo, f.cargo, f.calidad_juridica, f.decreto_delegacion || '', !!f.es_titular, !!f.activo]
      );
    }

    for (const d of store.departamentos || []) {
      await client.query(
        `INSERT INTO cdp_departamentos (id, codigo, nombre, sector, jefe_nombre, correo, activo)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [d.id, d.codigo, d.nombre, d.sector, d.jefe_nombre || '', d.correo || '', !!d.activo]
      );
    }

    for (const l of store.lineas_financiamiento || []) {
      await client.query(
        `INSERT INTO cdp_lineas_financiamiento (id, codigo, nombre, sector, descripcion, activo)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [l.id, l.codigo, l.nombre, l.sector, l.descripcion || '', !!l.activo]
      );
    }

    for (const i of store.imputaciones || []) {
      await client.query(
        `INSERT INTO cdp_imputaciones (id, subtitulo, item, asignacion, subasignacion, codigo_completo, nombre, cod_gasto_mp, activo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [i.id, i.subtitulo, i.item, i.asignacion || '', i.subasignacion || '', i.codigo_completo, i.nombre, i.cod_gasto_mp || null, !!i.activo]
      );
    }

    for (const p of store.presupuestos || []) {
      await client.query(
        `INSERT INTO cdp_presupuestos (id, anio, linea_financiamiento_id, imputacion_id, monto_inicial, modificaciones_netas, monto_reservado, monto_comprometido, estado, observacion, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [p.id, p.anio, p.linea_financiamiento_id, p.imputacion_id, p.monto_inicial, p.modificaciones_netas || 0, p.monto_reservado || 0, p.monto_comprometido || 0, p.estado || 'VIGENTE', p.observacion || '', p.created_at || new Date().toISOString(), p.updated_at || new Date().toISOString()]
      );
    }

    for (const pac of store.pac_items || []) {
      await client.query(
        `INSERT INTO cdp_pac_items (id, anio, linea_pac, producto_servicio, cantidad, monto_estimado, cantidad_oc, imputacion_codigo, imputacion_nombre, subtitulo, cod_gasto_mp, linea_financiamiento_id, tipo_compra, cod_tipo_compra, comentario, activo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [pac.id, pac.anio, pac.linea_pac, pac.producto_servicio, pac.cantidad || 1, pac.monto_estimado || 0, pac.cantidad_oc || 1, pac.imputacion_codigo, pac.imputacion_nombre || '', pac.subtitulo || '', pac.cod_gasto_mp || null, pac.linea_financiamiento_id || null, pac.tipo_compra || '', pac.cod_tipo_compra || null, pac.comentario || '', pac.activo !== false]
      );
    }

    for (const m of store.modificaciones_ppto || []) {
      await client.query(
        `INSERT INTO cdp_modificaciones_ppto (id, presupuesto_id, tipo, monto, documento_respaldo, fecha_modificacion, observacion, usuario_id, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [m.id, m.presupuesto_id, m.tipo, m.monto, m.documento_respaldo || '', m.fecha_modificacion || new Date().toISOString().slice(0, 10), m.observacion || '', m.usuario_id || null, m.created_at || new Date().toISOString()]
      );
    }

    for (const c of store.certificados || []) {
      await client.query(
        `INSERT INTO cdp_certificados (id, anio, numero_correlativo, codigo_certificado, codigo_verificacion, formato_cgr, presupuesto_id, linea_financiamiento_id, imputacion_id, departamento_id, pac_item_id, nombre_proyecto, monto_solicitado, glosa, informacion_adicional, orden_compra, monto_oc, tipo_codigo_inversion, codigo_inversion, monto_maximo_anio, compromisos_futuros_json, total_compromisos_futuros, snapshot_monto_total, snapshot_comprometido_previo, snapshot_monto_acto, snapshot_saldo_final, snapshot_imputacion_texto, snapshot_entidad_nombre, snapshot_entidad_id_estado, firmante_id, snapshot_firmante_nombre, snapshot_firmante_cargo, snapshot_firmante_calidad, estado, solicitante_id, fecha_solicitud, revisor_ppto_id, fecha_revision_ppto, observacion_ppto, aprobador_daf_id, fecha_emision, observacion_daf, motivo_anulacion, anulado_por_id, fecha_anulacion)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::jsonb,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43,$44,$45)`,
        [c.id, c.anio, c.numero_correlativo || null, c.codigo_certificado || null, c.codigo_verificacion || null, c.formato_cgr, c.presupuesto_id, c.linea_financiamiento_id, c.imputacion_id, c.departamento_id, c.pac_item_id || null, c.nombre_proyecto, c.monto_solicitado, c.glosa || '', c.informacion_adicional || '', c.orden_compra || '', c.monto_oc || null, c.tipo_codigo_inversion || null, c.codigo_inversion || null, c.monto_maximo_anio || null, JSON.stringify(c.compromisos_futuros_json || []), c.total_compromisos_futuros || 0, c.snapshot_monto_total ?? null, c.snapshot_comprometido_previo ?? null, c.snapshot_monto_acto ?? null, c.snapshot_saldo_final ?? null, c.snapshot_imputacion_texto || null, c.snapshot_entidad_nombre || null, c.snapshot_entidad_id_estado || null, c.firmante_id || null, c.snapshot_firmante_nombre || null, c.snapshot_firmante_cargo || null, c.snapshot_firmante_calidad || null, c.estado, c.solicitante_id || null, c.fecha_solicitud || new Date().toISOString(), c.revisor_ppto_id || null, c.fecha_revision_ppto || null, c.observacion_ppto || '', c.aprobador_daf_id || null, c.fecha_emision || null, c.observacion_daf || '', c.motivo_anulacion || '', c.anulado_por_id || null, c.fecha_anulacion || null]
      );
    }

    for (const mv of store.movimientos_ppto || []) {
      await client.query(
        `INSERT INTO cdp_movimientos_ppto (id, presupuesto_id, cdp_id, tipo_movimiento, monto, saldo_resultante, usuario_id, usuario_nombre, detalle, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [mv.id, mv.presupuesto_id, mv.cdp_id || null, mv.tipo_movimiento, mv.monto, mv.saldo_resultante, mv.usuario_id || null, mv.usuario_nombre || '', mv.detalle || '', mv.created_at || new Date().toISOString()]
      );
    }

    for (const h of store.historial || []) {
      await client.query(
        `INSERT INTO cdp_historial (id, cdp_id, estado_anterior, estado_nuevo, usuario_id, usuario_nombre, observacion, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [h.id, h.cdp_id, h.estado_anterior || null, h.estado_nuevo, h.usuario_id || null, h.usuario_nombre || '', h.observacion || '', h.created_at || new Date().toISOString()]
      );
    }

    for (const u of store.usuarios || []) {
      await client.query(
        `INSERT INTO cdp_usuarios (id, username, email, rut, nombre, cargo, departamento_id, password_hash, rol, debe_cambiar_clave, intentos_fallidos, bloqueado_hasta, activo, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [u.id, u.username, u.email, u.rut || '', u.nombre, u.cargo || '', u.departamento_id || null, u.password_hash, u.rol, !!u.debe_cambiar_clave, Number(u.intentos_fallidos || 0), u.bloqueado_hasta || null, !!u.activo, u.created_at || new Date().toISOString()]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
    pgPersistInFlight = false;
  }
}

async function ensureDatabaseExists(cfg) {
  const targetDb = cfg.database;
  const adminClient = new Client({ ...cfg, database: 'postgres' });
  try {
    await adminClient.connect();
    const check = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [targetDb]);
    if (check.rowCount === 0) {
      if (!/^[a-zA-Z0-9_]+$/.test(targetDb)) {
        throw new Error(`Nombre de base de datos inválido: ${targetDb}`);
      }
      await adminClient.query(`CREATE DATABASE ${targetDb}`);
      console.log(`✅ Base de datos PostgreSQL '${targetDb}' creada automáticamente en ${cfg.host}.`);
    }
  } finally {
    await adminClient.end().catch(() => {});
  }
}

async function initDatabase() {
  loadJsonStore();

  if (String(process.env.PG_ENABLED || '').toLowerCase() === 'true') {
    const cfg = getPgConfig();
    try {
      await ensureDatabaseExists(cfg).catch(() => {});
      pgPool = new Pool(cfg);
      await pgPool.query('SELECT 1');
      await ensurePostgresTables(pgPool);

      // Si ya existe estado guardado en PostgreSQL, cargarlo como fuente de verdad
      const snap = await pgPool.query('SELECT payload FROM cdp_app_state WHERE id = 1');
      if (snap.rowCount > 0 && snap.rows[0].payload) {
        store = snap.rows[0].payload;
        if (!store.correlativos) store.correlativos = {};
        if (!store.adjuntos) store.adjuntos = [];
        syncPacSeedIntoStore(store);
        const tmpPath = `${STORE_PATH}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
        fs.renameSync(tmpPath, STORE_PATH);
        console.log(`✅ Estado cargado desde PostgreSQL (${cfg.host}:${cfg.port}/${cfg.database}).`);
      } else {
        // Primera ejecución en PostgreSQL: sembrar estado inicial completo
        await persistStoreToPostgres();
        console.log(`✅ Semilla inicial (incluyendo PAC 2027) sincronizada hacia PostgreSQL (${cfg.host}:${cfg.port}/${cfg.database}).`);
      }

      dbMode = 'POSTGRESQL_18';
      console.log(`✅ Conectado a PostgreSQL (${cfg.host}:${cfg.port}/${cfg.database}) — Persistencia activa.`);
    } catch (err) {
      console.warn(`⚠️ PostgreSQL no disponible (${err.message}). Operando en modo respaldo local JSON (${STORE_PATH}).`);
      pgPool = null;
      dbMode = 'JSON_LOCAL';
    }
  } else {
    dbMode = 'JSON_LOCAL';
    console.log(`✅ Almacenamiento local JSON activo (${STORE_PATH}). Para PostgreSQL 18.6 activar PG_ENABLED=true en .env.`);
  }
}

async function ensurePostgresTables(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS cdp_app_state (
      id INTEGER PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS cdp_configuracion_institucional (
      id INTEGER PRIMARY KEY,
      nombre_entidad VARCHAR(250) NOT NULL,
      codigo_estado_id VARCHAR(80) NOT NULL,
      url_codificador VARCHAR(200),
      direccion_pie VARCHAR(200),
      fono_pie VARCHAR(80),
      sitio_web VARCHAR(120),
      anio_activo INTEGER DEFAULT 2027
    );
    CREATE TABLE IF NOT EXISTS cdp_firmantes (
      id SERIAL PRIMARY KEY,
      rut VARCHAR(20),
      nombre_completo VARCHAR(180) NOT NULL,
      cargo VARCHAR(180) NOT NULL,
      calidad_juridica VARCHAR(40) NOT NULL,
      decreto_delegacion VARCHAR(180),
      es_titular BOOLEAN DEFAULT FALSE,
      activo BOOLEAN DEFAULT TRUE
    );
    CREATE TABLE IF NOT EXISTS cdp_departamentos (
      id SERIAL PRIMARY KEY,
      codigo VARCHAR(20) UNIQUE NOT NULL,
      nombre VARCHAR(200) NOT NULL,
      sector VARCHAR(30) NOT NULL,
      jefe_nombre VARCHAR(160),
      correo VARCHAR(160),
      activo BOOLEAN DEFAULT TRUE
    );
    CREATE TABLE IF NOT EXISTS cdp_lineas_financiamiento (
      id SERIAL PRIMARY KEY,
      codigo VARCHAR(40) UNIQUE NOT NULL,
      nombre VARCHAR(220) NOT NULL,
      sector VARCHAR(30) NOT NULL,
      descripcion TEXT,
      activo BOOLEAN DEFAULT TRUE
    );
    CREATE TABLE IF NOT EXISTS cdp_imputaciones (
      id SERIAL PRIMARY KEY,
      subtitulo VARCHAR(10) NOT NULL,
      item VARCHAR(10) NOT NULL,
      asignacion VARCHAR(10) DEFAULT '',
      subasignacion VARCHAR(10) DEFAULT '',
      codigo_completo VARCHAR(40) UNIQUE NOT NULL,
      nombre VARCHAR(250) NOT NULL,
      cod_gasto_mp INTEGER,
      activo BOOLEAN DEFAULT TRUE
    );
    ALTER TABLE cdp_imputaciones ADD COLUMN IF NOT EXISTS cod_gasto_mp INTEGER;
    CREATE TABLE IF NOT EXISTS cdp_pac_items (
      id SERIAL PRIMARY KEY,
      anio INTEGER NOT NULL,
      linea_pac INTEGER NOT NULL,
      producto_servicio VARCHAR(400) NOT NULL,
      cantidad INTEGER DEFAULT 1,
      monto_estimado NUMERIC(18,0) DEFAULT 0,
      cantidad_oc INTEGER DEFAULT 1,
      imputacion_codigo VARCHAR(40),
      imputacion_nombre VARCHAR(250),
      subtitulo VARCHAR(10),
      cod_gasto_mp INTEGER,
      linea_financiamiento_id INTEGER,
      tipo_compra VARCHAR(120),
      cod_tipo_compra INTEGER,
      comentario TEXT,
      activo BOOLEAN DEFAULT TRUE
    );
    CREATE TABLE IF NOT EXISTS cdp_presupuestos (
      id SERIAL PRIMARY KEY,
      anio INTEGER NOT NULL,
      linea_financiamiento_id INTEGER NOT NULL REFERENCES cdp_lineas_financiamiento(id),
      imputacion_id INTEGER NOT NULL REFERENCES cdp_imputaciones(id),
      monto_inicial NUMERIC(18,0) NOT NULL DEFAULT 0,
      modificaciones_netas NUMERIC(18,0) NOT NULL DEFAULT 0,
      monto_reservado NUMERIC(18,0) NOT NULL DEFAULT 0,
      monto_comprometido NUMERIC(18,0) NOT NULL DEFAULT 0,
      estado VARCHAR(20) NOT NULL DEFAULT 'VIGENTE',
      observacion TEXT,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW(),
      UNIQUE (anio, linea_financiamiento_id, imputacion_id)
    );
    CREATE TABLE IF NOT EXISTS cdp_modificaciones_ppto (
      id SERIAL PRIMARY KEY,
      presupuesto_id INTEGER NOT NULL REFERENCES cdp_presupuestos(id),
      tipo VARCHAR(30) NOT NULL,
      monto NUMERIC(18,0) NOT NULL,
      documento_respaldo VARCHAR(180),
      fecha_modificacion DATE NOT NULL,
      observacion TEXT,
      usuario_id INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS cdp_certificados (
      id SERIAL PRIMARY KEY,
      anio INTEGER NOT NULL,
      numero_correlativo INTEGER,
      codigo_certificado VARCHAR(40),
      codigo_verificacion VARCHAR(40) UNIQUE,
      formato_cgr VARCHAR(30) NOT NULL,
      presupuesto_id INTEGER NOT NULL REFERENCES cdp_presupuestos(id),
      linea_financiamiento_id INTEGER NOT NULL,
      imputacion_id INTEGER NOT NULL,
      departamento_id INTEGER NOT NULL,
      pac_item_id INTEGER,
      nombre_proyecto VARCHAR(300) NOT NULL,
      monto_solicitado NUMERIC(18,0) NOT NULL,
      glosa TEXT,
      informacion_adicional TEXT,
      orden_compra VARCHAR(80),
      monto_oc NUMERIC(18,0),
      tipo_codigo_inversion VARCHAR(10),
      codigo_inversion VARCHAR(80),
      monto_maximo_anio NUMERIC(18,0),
      compromisos_futuros_json JSONB DEFAULT '[]'::jsonb,
      total_compromisos_futuros NUMERIC(18,0) DEFAULT 0,
      snapshot_monto_total NUMERIC(18,0),
      snapshot_comprometido_previo NUMERIC(18,0),
      snapshot_monto_acto NUMERIC(18,0),
      snapshot_saldo_final NUMERIC(18,0),
      snapshot_imputacion_texto VARCHAR(300),
      snapshot_entidad_nombre VARCHAR(250),
      snapshot_entidad_id_estado VARCHAR(80),
      firmante_id INTEGER,
      snapshot_firmante_nombre VARCHAR(180),
      snapshot_firmante_cargo VARCHAR(180),
      snapshot_firmante_calidad VARCHAR(40),
      estado VARCHAR(30) NOT NULL DEFAULT 'INGRESADO',
      solicitante_id INTEGER,
      fecha_solicitud TIMESTAMP DEFAULT NOW(),
      revisor_ppto_id INTEGER,
      fecha_revision_ppto TIMESTAMP,
      observacion_ppto TEXT,
      aprobador_daf_id INTEGER,
      fecha_emision TIMESTAMP,
      observacion_daf TEXT,
      motivo_anulacion TEXT,
      anulado_por_id INTEGER,
      fecha_anulacion TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS cdp_movimientos_ppto (
      id SERIAL PRIMARY KEY,
      presupuesto_id INTEGER NOT NULL REFERENCES cdp_presupuestos(id),
      cdp_id INTEGER,
      tipo_movimiento VARCHAR(40) NOT NULL,
      monto NUMERIC(18,0) NOT NULL,
      saldo_resultante NUMERIC(18,0) NOT NULL,
      usuario_id INTEGER,
      usuario_nombre VARCHAR(180),
      detalle TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS cdp_historial (
      id SERIAL PRIMARY KEY,
      cdp_id INTEGER NOT NULL REFERENCES cdp_certificados(id),
      estado_anterior VARCHAR(30),
      estado_nuevo VARCHAR(30) NOT NULL,
      usuario_id INTEGER,
      usuario_nombre VARCHAR(180),
      observacion TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS cdp_usuarios (
      id SERIAL PRIMARY KEY,
      username VARCHAR(80) UNIQUE NOT NULL,
      email VARCHAR(160) UNIQUE NOT NULL,
      rut VARCHAR(20),
      nombre VARCHAR(180) NOT NULL,
      cargo VARCHAR(160),
      departamento_id INTEGER,
      password_hash VARCHAR(200) NOT NULL,
      rol VARCHAR(30) NOT NULL,
      debe_cambiar_clave BOOLEAN DEFAULT FALSE,
      intentos_fallidos INTEGER DEFAULT 0,
      bloqueado_hasta TIMESTAMP,
      activo BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW()
    );
    ALTER TABLE cdp_certificados ADD COLUMN IF NOT EXISTS pac_item_id INTEGER;
  `);
}

function nextId(arr) {
  return arr.length === 0 ? 1 : Math.max(...arr.map(x => Number(x.id || 0))) + 1;
}

function computePartidaMetrics(p) {
  const monto_inicial = Number(p.monto_inicial || 0);
  const modificaciones_netas = Number(p.modificaciones_netas || 0);
  const monto_vigente = monto_inicial + modificaciones_netas;
  const monto_reservado = Number(p.monto_reservado || 0);
  const monto_comprometido = Number(p.monto_comprometido || 0);
  const saldo_disponible = monto_vigente - monto_reservado - monto_comprometido;
  const porcentaje_ejecucion = monto_vigente > 0
    ? Number((((monto_comprometido + monto_reservado) / monto_vigente) * 100).toFixed(1))
    : 0;
  return {
    ...p,
    monto_inicial,
    modificaciones_netas,
    monto_vigente,
    monto_reservado,
    monto_comprometido,
    saldo_disponible,
    porcentaje_ejecucion
  };
}

function enrichPresupuesto(p) {
  const linea = store.lineas_financiamiento.find(l => l.id === p.linea_financiamiento_id);
  const imp = store.imputaciones.find(i => i.id === p.imputacion_id);
  return {
    ...computePartidaMetrics(p),
    linea_codigo: linea?.codigo || '',
    linea_nombre: linea?.nombre || 'Sin línea',
    linea_sector: linea?.sector || '',
    imputacion_codigo: imp?.codigo_completo || '',
    imputacion_nombre: imp?.nombre || '',
    subtitulo: imp?.subtitulo || ''
  };
}

function enrichCertificado(c) {
  const linea = store.lineas_financiamiento.find(l => l.id === c.linea_financiamiento_id);
  const imp = store.imputaciones.find(i => i.id === c.imputacion_id);
  const dep = store.departamentos.find(d => d.id === c.departamento_id);
  const sol = store.usuarios.find(u => u.id === c.solicitante_id);
  const rev = store.usuarios.find(u => u.id === c.revisor_ppto_id);
  const apr = store.usuarios.find(u => u.id === c.aprobador_daf_id);
  const part = store.presupuestos.find(p => p.id === c.presupuesto_id);
  return {
    ...c,
    linea_codigo: linea?.codigo || '',
    linea_nombre: linea?.nombre || '',
    linea_sector: linea?.sector || '',
    imputacion_codigo: imp?.codigo_completo || '',
    imputacion_nombre: imp?.nombre || '',
    subtitulo: imp?.subtitulo || '',
    departamento_nombre: dep?.nombre || '',
    solicitante_nombre: sol?.nombre || '',
    revisor_ppto_nombre: rev?.nombre || '',
    aprobador_daf_nombre: apr?.nombre || '',
    partida_actual: part ? computePartidaMetrics(part) : null
  };
}

function generateVerificationCode(anio, correlativo) {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CMDS-${anio}-${String(correlativo).padStart(4, '0')}-${rand}`;
}

function enrichPacItem(item) {
  const related = store.certificados.filter(c => c.pac_item_id === item.id && !['RECHAZADO_PPTO', 'RECHAZADO_DAF', 'ANULADO'].includes(c.estado));
  const emitidos = related.filter(c => c.estado === 'APROBADO_DAF');
  const reservados = related.filter(c => ['INGRESADO', 'ACEPTADO_PPTO'].includes(c.estado));
  const monto_emitido_cdp = emitidos.reduce((acc, c) => acc + Number(c.monto_solicitado || 0), 0);
  const monto_reservado_cdp = reservados.reduce((acc, c) => acc + Number(c.monto_solicitado || 0), 0);
  const linea = store.lineas_financiamiento.find(l => l.id === item.linea_financiamiento_id);
  const partidasDisponibles = store.presupuestos
    .filter(p => p.anio === item.anio)
    .map(enrichPresupuesto)
    .filter(p => p.imputacion_codigo === item.imputacion_codigo);
  return {
    ...item,
    linea_codigo: linea?.codigo || '',
    linea_nombre: linea?.nombre || 'Sin asignar',
    linea_sector: linea?.sector || '',
    cdp_count: related.length,
    cdp_emitidos_count: emitidos.length,
    monto_emitido_cdp,
    monto_reservado_cdp,
    saldo_planificado: Number(item.monto_estimado || 0) - monto_emitido_cdp - monto_reservado_cdp,
    tiene_partida_presupuesto: partidasDisponibles.length > 0
  };
}

function getStore() {
  if (!store) loadJsonStore();
  return store;
}

function getDbMode() {
  return dbMode;
}

module.exports = {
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
};
