const nodemailer = require('nodemailer');
const { getStore, saveJsonStore, nextId } = require('../db');

function formatCLP(n) {
  return `$${Number(n || 0).toLocaleString('es-CL')}`;
}

function buildEmailHtml({ titulo, subtitulo, cdp, observacion, urlSistema }) {
  return `
    <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
      <div style="background: #016098; color: #ffffff; padding: 18px 24px;">
        <div style="font-size: 11px; letter-spacing: 1px; color: #39BABD; font-weight: bold;">CMDS ANTOFAGASTA · SISTEMA CDP-2027</div>
        <h2 style="margin: 6px 0 0 0; font-size: 18px;">${titulo}</h2>
        <p style="margin: 4px 0 0 0; font-size: 12px; color: #dbeafe;">${subtitulo}</p>
      </div>
      <div style="padding: 20px 24px; background: #ffffff; color: #1e293b; font-size: 13px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 14px;">
          <tr><td style="padding: 6px 0; color: #64748b; width: 40%;">Folio / Solicitud:</td><td style="padding: 6px 0; font-weight: bold; color: #016098;">${cdp.codigo_certificado || `SOL-${cdp.id}`}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Estado Actual:</td><td style="padding: 6px 0; font-weight: bold;">${cdp.estado}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Proyecto / Concepto:</td><td style="padding: 6px 0; font-weight: bold;">${cdp.nombre_proyecto}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Unidad Requirente:</td><td style="padding: 6px 0;">${cdp.departamento_nombre || '-'}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Imputación:</td><td style="padding: 6px 0;">${cdp.imputacion_codigo || ''} ${cdp.imputacion_nombre ? '— ' + cdp.imputacion_nombre : ''}</td></tr>
          <tr><td style="padding: 6px 0; color: #64748b;">Monto:</td><td style="padding: 6px 0; font-weight: bold; color: #016098; font-size: 15px;">${formatCLP(cdp.monto_solicitado)}</td></tr>
        </table>
        ${observacion ? `<div style="background: #f8fafc; border-left: 4px solid #39BABD; padding: 10px 14px; margin-bottom: 16px;"><strong>Observación:</strong><br/>${observacion}</div>` : ''}
        <a href="${urlSistema}/cdp" style="display: inline-block; background: #016098; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-weight: bold; font-size: 12px;">Abrir Bandeja CDP-2027</a>
      </div>
      <div style="background: #f1f5f9; padding: 12px 24px; font-size: 11px; color: #64748b; text-align: center;">
        Corporación Municipal de Desarrollo Social de Antofagasta · Instructivo CGR N° IN4/2026
      </div>
    </div>
  `;
}

function getSmtpConfig(store) {
  const cfg = store.configuracion || {};
  return {
    enabled: cfg.smtp_enabled === true || String(process.env.SMTP_ENABLED || '').toLowerCase() === 'true',
    host: cfg.smtp_host || process.env.SMTP_HOST || 'smtp.office365.com',
    port: Number(cfg.smtp_port || process.env.SMTP_PORT || 587),
    secure: cfg.smtp_secure === true || String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
    user: cfg.smtp_user || process.env.SMTP_USER || '',
    pass: cfg.smtp_pass || process.env.SMTP_PASS || '',
    correo_presupuesto: cfg.correo_presupuesto || process.env.CORREO_PRESUPUESTO || '',
    correo_daf: cfg.correo_daf || process.env.CORREO_DAF || ''
  };
}

async function sendEmailIfConfigured(store, toList, subject, html, evento = '') {
  const smtp = getSmtpConfig(store);
  const cleanTo = [...new Set(toList.filter(e => e && String(e).includes('@')).map(e => String(e).trim().toLowerCase()))];
  if (!smtp.enabled || !smtp.user || !smtp.pass || cleanTo.length === 0) {
    console.log(`ℹ️ [CDP-MAIL] Omitido (${evento}): enabled=${smtp.enabled}, user=${!!smtp.user}, pass=${!!smtp.pass}, destinatarios=${cleanTo.length}`);
    return { sent: false, reason: 'SMTP no habilitado o sin destinatarios' };
  }
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: { user: smtp.user, pass: smtp.pass },
    tls: { ciphers: 'SSLv3', rejectUnauthorized: false }
  });
  try {
    await transporter.sendMail({
      from: `"CMDS Sistema CDP-2027" <${smtp.user}>`,
      to: cleanTo.join(', '),
      subject,
      html
    });
    console.log(`📧 [CDP-MAIL] Enviado (${evento}) a: ${cleanTo.join(', ')}`);
    return { sent: true, to: cleanTo };
  } catch (err) {
    console.warn(`⚠️ [CDP-MAIL] Error envío grupal (${evento}): ${err.message}. Reintentando envío individual...`);
    const sentTo = [];
    for (const addr of cleanTo) {
      try {
        await transporter.sendMail({
          from: `"CMDS Sistema CDP-2027" <${smtp.user}>`,
          to: addr,
          subject,
          html
        });
        sentTo.push(addr);
      } catch (e2) {
        console.warn(`⚠️ [CDP-MAIL] Falló envío individual a ${addr}: ${e2.message}`);
      }
    }
    if (sentTo.length > 0) {
      console.log(`📧 [CDP-MAIL] Enviado individualmente (${evento}) a: ${sentTo.join(', ')}`);
      return { sent: true, to: sentTo };
    }
    return { sent: false, reason: err.message };
  }
}

async function sendTestEmail(destinatario) {
  const store = getStore();
  const smtp = getSmtpConfig(store);
  if (!smtp.user || !smtp.pass) {
    throw new Error('Debe configurar usuario y contraseña SMTP antes de enviar un correo de prueba.');
  }
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: { user: smtp.user, pass: smtp.pass },
    tls: { ciphers: 'SSLv3', rejectUnauthorized: false }
  });
  await transporter.sendMail({
    from: `"CMDS Sistema CDP-2027" <${smtp.user}>`,
    to: destinatario,
    subject: '[CDP-2027 CMDS] Correo de prueba de notificaciones',
    html: `<p>Conexión SMTP verificada correctamente desde <strong>Sistema CDP-2027 CMDS</strong> (${smtp.host}:${smtp.port}).</p>`
  });
  return true;
}

/**
 * Emite notificaciones internas (campanita) + correos SMTP según transición del flujo CDP
 */
function notifyWorkflowEvent(evento, cdp, actorNombre, observacion = '') {
  const store = getStore();
  if (!Array.isArray(store.notificaciones)) store.notificaciones = [];
  const smtp = getSmtpConfig(store);
  const urlSistema = (process.env.APP_PUBLIC_URL || 'http://localhost:3010').replace(/\/$/, '');

  const dep = store.departamentos.find(d => d.id === cdp.departamento_id);
  const solicitante = store.usuarios.find(u => u.id === cdp.solicitante_id);
  const pptoUsers = store.usuarios.filter(u => u.activo && u.rol === 'PRESUPUESTO');
  const dafUsers = store.usuarios.filter(u => u.activo && u.rol === 'DAF');
  const adminUsers = store.usuarios.filter(u => u.activo && u.rol === 'ADMIN_SISTEMA');
  const deptoUsers = store.usuarios.filter(u => u.activo && u.rol === 'SOLICITANTE' && u.departamento_id === cdp.departamento_id);

  const requirenteUsers = new Map();
  if (solicitante) requirenteUsers.set(solicitante.id, solicitante);
  deptoUsers.forEach(u => requirenteUsers.set(u.id, u));

  const requirenteEmails = [
    solicitante?.email,
    dep?.correo,
    ...deptoUsers.map(u => u.email)
  ];
  const pptoEmails = [smtp.correo_presupuesto, ...pptoUsers.map(u => u.email)];
  const dafEmails = [smtp.correo_daf, ...dafUsers.map(u => u.email)];

  const targetUserIds = new Set();
  let targetEmails = [];
  let titulo = '';
  let subtitulo = '';
  let mensaje = '';

  const ref = cdp.codigo_certificado || `Solicitud #${cdp.id}`;

  switch (evento) {
    case 'INGRESADO':
    case 'REENVIADO':
      titulo = evento === 'REENVIADO' ? `CDP Corregido y Reenviado: ${ref}` : `Nuevo CDP por Revisar: ${ref}`;
      subtitulo = `${cdp.departamento_nombre || 'Unidad Requirente'} ingresó solicitud por ${formatCLP(cdp.monto_solicitado)}`;
      mensaje = `${actorNombre} ${evento === 'REENVIADO' ? 'corrigió y reenvió' : 'ingresó'} ${ref} ("${cdp.nombre_proyecto}") por ${formatCLP(cdp.monto_solicitado)}. Pendiente revisión de Presupuesto.`;
      pptoUsers.forEach(u => targetUserIds.add(u.id));
      adminUsers.forEach(u => targetUserIds.add(u.id));
      requirenteUsers.forEach(u => targetUserIds.add(u.id));
      targetEmails = [...pptoEmails, ...requirenteEmails];
      break;

    case 'ACEPTADO_PPTO':
      titulo = `CDP Visado por Presupuesto (Pendiente DAF): ${ref}`;
      subtitulo = `Aprobado por Presupuesto · Requiere aprobación y emisión DAF`;
      mensaje = `Presupuesto (${actorNombre}) visó ${ref} ("${cdp.nombre_proyecto}") por ${formatCLP(cdp.monto_solicitado)}. Pasó a aprobación de DAF.`;
      dafUsers.forEach(u => targetUserIds.add(u.id));
      adminUsers.forEach(u => targetUserIds.add(u.id));
      requirenteUsers.forEach(u => targetUserIds.add(u.id));
      targetEmails = [...dafEmails, ...requirenteEmails];
      break;

    case 'OBSERVADO_PPTO':
      titulo = `CDP Devuelto con Observaciones por Presupuesto: ${ref}`;
      subtitulo = `Puede modificar y reenviar esta solicitud desde su bandeja`;
      mensaje = `Presupuesto (${actorNombre}) devolvió ${ref} para corrección: ${observacion}`;
      requirenteUsers.forEach(u => targetUserIds.add(u.id));
      targetEmails = [...requirenteEmails];
      break;

    case 'RECHAZADO_PPTO':
      titulo = `CDP Rechazado Definitivamente por Presupuesto: ${ref}`;
      subtitulo = `Solicitud cerrada y saldo reservado liberado`;
      mensaje = `Presupuesto (${actorNombre}) rechazó definitivamente ${ref}: ${observacion}`;
      requirenteUsers.forEach(u => targetUserIds.add(u.id));
      targetEmails = [...requirenteEmails];
      break;

    case 'APROBADO_DAF':
      titulo = `¡Certificado Oficial Emitido! ${ref}`;
      subtitulo = `Aprobado por DAF · PDF formato CGR IN4/2026 disponible para descarga`;
      mensaje = `DAF (${actorNombre}) aprobó y emitió ${ref} ("${cdp.nombre_proyecto}") por ${formatCLP(cdp.monto_solicitado)}. Ya puede descargar el certificado oficial.`;
      requirenteUsers.forEach(u => targetUserIds.add(u.id));
      pptoUsers.forEach(u => targetUserIds.add(u.id));
      targetEmails = [...requirenteEmails, ...pptoEmails];
      break;

    case 'OBSERVADO_DAF':
      titulo = `CDP Devuelto con Observaciones por DAF: ${ref}`;
      subtitulo = `Puede modificar y reenviar esta solicitud desde su bandeja`;
      mensaje = `DAF (${actorNombre}) devolvió ${ref} para corrección: ${observacion}`;
      requirenteUsers.forEach(u => targetUserIds.add(u.id));
      pptoUsers.forEach(u => targetUserIds.add(u.id));
      targetEmails = [...requirenteEmails, ...pptoEmails];
      break;

    case 'RECHAZADO_DAF':
      titulo = `CDP Rechazado Definitivamente por DAF: ${ref}`;
      subtitulo = `Solicitud cerrada y saldo reservado liberado`;
      mensaje = `DAF (${actorNombre}) rechazó definitivamente ${ref}: ${observacion}`;
      requirenteUsers.forEach(u => targetUserIds.add(u.id));
      pptoUsers.forEach(u => targetUserIds.add(u.id));
      targetEmails = [...requirenteEmails, ...pptoEmails];
      break;

    case 'ANULADO':
      titulo = `Certificado Anulado: ${ref}`;
      subtitulo = `Saldo comprometido devuelto al presupuesto`;
      mensaje = `DAF (${actorNombre}) anuló ${ref}: ${observacion}`;
      requirenteUsers.forEach(u => targetUserIds.add(u.id));
      pptoUsers.forEach(u => targetUserIds.add(u.id));
      targetEmails = [...requirenteEmails, ...pptoEmails];
      break;

    default:
      return;
  }

  const now = new Date().toISOString();
  for (const uid of targetUserIds) {
    store.notificaciones.unshift({
      id: nextId(store.notificaciones),
      usuario_id: uid,
      cdp_id: cdp.id,
      evento,
      titulo,
      mensaje,
      leida: false,
      created_at: now
    });
  }
  if (store.notificaciones.length > 1000) {
    store.notificaciones = store.notificaciones.slice(0, 1000);
  }
  saveJsonStore();

  // Envío asíncrono no bloqueante por correo SMTP (si está habilitado)
  const html = buildEmailHtml({ titulo, subtitulo, cdp, observacion, urlSistema });
  sendEmailIfConfigured(store, targetEmails, `[CDP-2027 CMDS] ${titulo}`, html, evento).catch(() => {});
}

module.exports = {
  notifyWorkflowEvent,
  sendTestEmail
};
