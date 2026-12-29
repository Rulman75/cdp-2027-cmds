const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

const LOGO_PATH = path.join(__dirname, '../assets/logo.png');

function formatCLP(n) {
  const num = Number(n || 0);
  return num.toLocaleString('es-CL');
}

function formatDateCL(isoStr) {
  if (!isoStr) return '-';
  const d = new Date(isoStr);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function calidadLabel(calidad) {
  if (calidad === 'PLANTA') return 'Planta';
  if (calidad === 'CONTRATA') return 'Contrata';
  if (calidad === 'HONORARIOS_AGENTE_PUBLICO') return 'Honorarios (Agente Público)';
  return calidad || 'Planta';
}

async function generateCdpPdfBuffer(cdp, config) {
  const publicUrl = (process.env.APP_PUBLIC_URL || 'http://localhost:3010').replace(/\/$/, '');
  const verifyUrl = `${publicUrl}/verificar/${cdp.codigo_verificacion || cdp.id}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    margin: 1,
    width: 110,
    color: { dark: '#016098', light: '#FFFFFF' }
  });
  const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margins: { top: 44, bottom: 44, left: 50, right: 50 },
      info: {
        Title: `Certificado de Disponibilidad Presupuestaria ${cdp.codigo_certificado || cdp.id}`,
        Author: config.nombre_entidad,
        Subject: 'Certificado de Disponibilidad Presupuestaria — Instructivo CGR N° IN4/2026'
      }
    });

    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width;
    const contentW = pageW - 100;
    const leftX = 50;

    // Marca de agua si está ANULADO
    if (cdp.estado === 'ANULADO') {
      doc.save();
      doc.rotate(-35, { origin: [pageW / 2, doc.page.height / 2] });
      doc.font('Helvetica-Bold').fontSize(84).fillColor('#EB567F').opacity(0.18);
      doc.text('ANULADO', 60, doc.page.height / 2 - 40, { align: 'center', width: pageW - 120 });
      doc.restore();
    }

    // Cabecera institucional CMDS
    let y = 38;
    if (fs.existsSync(LOGO_PATH)) {
      try {
        doc.image(LOGO_PATH, leftX, y, { fit: [78, 52] });
      } catch {}
    }

    doc.fillColor('#016098').font('Helvetica-Bold').fontSize(11);
    doc.text(cdp.snapshot_entidad_nombre || config.nombre_entidad, leftX + 88, y + 4, {
      width: contentW - 88,
      align: 'left'
    });
    doc.fillColor('#475569').font('Helvetica').fontSize(8.5);
    doc.text('Dirección de Administración y Finanzas · Unidad de Presupuesto', leftX + 88, y + 20, {
      width: contentW - 88
    });
    doc.fillColor('#39BABD').font('Helvetica-Bold').fontSize(8);
    doc.text(
      cdp.formato_cgr === 'SUBTITULO_31'
        ? 'FORMATO OFICIAL ANEXO ÚNICO — INSTRUCTIVO CGR N° IN4/2026 (SUBTÍTULO 31)'
        : cdp.subtitulo === '29'
        ? 'FORMATO ESTÁNDAR CGR N° IN4/2026 (SUBTÍTULO 29 — ACTIVOS NO FINANCIEROS)'
        : 'FORMATO OFICIAL ANEXO ÚNICO — INSTRUCTIVO CGR N° IN4/2026 (SUBTÍTULOS 22, 24 Y 33)',
      leftX + 88,
      y + 34,
      { width: contentW - 88 }
    );

    y += 62;
    doc.moveTo(leftX, y).lineTo(leftX + contentW, y).lineWidth(1.5).strokeColor('#016098').stroke();
    y += 14;

    // Marco exterior oficial CGR
    const frameStartY = y;

    // Título oficial
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(13.5);
    doc.text('CERTIFICADO DE DISPONIBILIDAD PRESUPUESTARIA', leftX + 12, y + 10, {
      width: contentW - 24,
      align: 'center'
    });
    y += 34;

    // Bloque de cabecera obligatorio CGR
    const metaRows = [
      ['N°:', `${cdp.numero_correlativo ? String(cdp.numero_correlativo).padStart(4, '0') : 'BORRADOR'} / ${cdp.anio} (${cdp.codigo_certificado || 'SIN EMISIÓN'})`],
      ['NOMBRE DE LA ENTIDAD (Servicio):', cdp.snapshot_entidad_nombre || config.nombre_entidad],
      ['IDENTIFICADOR CODIFICADOR DEL ESTADO (ID):', cdp.snapshot_entidad_id_estado || config.codigo_estado_id],
      ['FECHA DE EMISIÓN:', formatDateCL(cdp.fecha_emision || cdp.fecha_solicitud)]
    ];

    for (const [label, value] of metaRows) {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0f172a');
      doc.text(label, leftX + 14, y, { width: contentW - 28, continued: true });
      doc.font('Helvetica').fillColor('#1e293b');
      doc.text(` ${value}`, { width: contentW - 28 });
      y = doc.y + 4;
    }

    y += 10;

    // Texto certificatorio oficial
    const isSub31 = cdp.formato_cgr === 'SUBTITULO_31';
    const introText = isSub31
      ? 'Quien suscribe certifica que se cuenta con recursos para financiar el (estudio, programa o proyecto) que indica, según el siguiente detalle:'
      : 'Quien suscribe certifica que se cuenta con recursos para financiar el (proyecto, iniciativa, programa, servicios o bienes) que indica, según el siguiente detalle:';

    doc.font('Helvetica').fontSize(9.5).fillColor('#1e293b');
    doc.text(introText, leftX + 14, y, { width: contentW - 28, align: 'justify' });
    y = doc.y + 8;

    if (!isSub31) {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#016098');
      doc.text(`Iniciativa / Concepto: `, leftX + 14, y, { continued: true });
      doc.font('Helvetica').fillColor('#0f172a');
      doc.text(cdp.nombre_proyecto || '-', { width: contentW - 28 });
      y = doc.y + 10;
    } else {
      y += 4;
    }

    // Tabla oficial CGR
    const tableX = leftX + 14;
    const tableW = contentW - 28;
    const col1W = Math.round(tableW * 0.56);
    const col2W = tableW - col1W;

    let rows = [];
    if (isSub31) {
      const futuros = Array.isArray(cdp.compromisos_futuros_json) ? cdp.compromisos_futuros_json : [];
      const detalleFuturos = futuros.length > 0
        ? `\n(${futuros.map(f => `${f.anio}: $${formatCLP(f.monto)}`).join(' · ')})`
        : '';
      const rawCod = String(cdp.codigo_inversion || '-').trim();
      const tipoCod = cdp.tipo_codigo_inversion || 'INI';
      const codDisplay = rawCod.toUpperCase().startsWith(tipoCod) ? rawCod : `${tipoCod} ${rawCod}`;
      rows = [
        ['Nombre', cdp.nombre_proyecto || '-'],
        ['Código (BIP o INI, según corresponda)', codDisplay],
        ['Imputación presupuestaria', cdp.snapshot_imputacion_texto || `${cdp.imputacion_codigo} — ${cdp.imputacion_nombre}`],
        ['Año ejercicio presupuestario', String(cdp.anio)],
        ['Monto máximo para el presente año', `$ ${formatCLP(cdp.monto_maximo_anio ?? cdp.monto_solicitado)}`],
        ['Monto máximo de los compromisos futuros, año/s', `$ ${formatCLP(cdp.total_compromisos_futuros || 0)}${detalleFuturos}`]
      ];
    } else {
      const total = cdp.snapshot_monto_total ?? (cdp.partida_actual?.monto_vigente || 0);
      const compPrevio = cdp.snapshot_comprometido_previo ?? (cdp.partida_actual?.monto_comprometido || 0);
      const montoActo = cdp.snapshot_monto_acto ?? cdp.monto_solicitado;
      const saldoFinal = cdp.snapshot_saldo_final ?? Math.max(0, total - compPrevio - montoActo);
      rows = [
        ['Imputación presupuestaria', cdp.snapshot_imputacion_texto || `${cdp.imputacion_codigo} — ${cdp.imputacion_nombre}`],
        ['Año ejercicio presupuestario', String(cdp.anio)],
        ['Monto total contemplado en el presupuesto', `$ ${formatCLP(total)}`],
        ['Monto comprometido a la fecha', `$ ${formatCLP(compPrevio)}`],
        ['Monto comprometido por el acto administrativo', `$ ${formatCLP(montoActo)}`],
        ['Saldo final', `$ ${formatCLP(saldoFinal)}`]
      ];
    }

    for (let idx = 0; idx < rows.length; idx++) {
      const [k, v] = rows[idx];
      doc.font('Helvetica-Bold').fontSize(9);
      const h1 = doc.heightOfString(k, { width: col1W - 14 });
      doc.font(idx === rows.length - 1 ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5);
      const h2 = doc.heightOfString(v, { width: col2W - 14 });
      const rowH = Math.max(24, Math.max(h1, h2) + 12);

      // Fondo sutil para fila final (Saldo final)
      if (!isSub31 && idx === rows.length - 1) {
        doc.rect(tableX, y, tableW, rowH).fill('#f0f9ff');
      } else if (idx % 2 === 0) {
        doc.rect(tableX, y, tableW, rowH).fill('#f8fafc');
      }

      doc.rect(tableX, y, col1W, rowH).lineWidth(0.75).strokeColor('#334155').stroke();
      doc.rect(tableX + col1W, y, col2W, rowH).lineWidth(0.75).strokeColor('#334155').stroke();

      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9);
      doc.text(k, tableX + 7, y + 6, { width: col1W - 14 });

      const isAmount = v.startsWith('$');
      doc.fillColor(!isSub31 && idx === rows.length - 1 ? '#016098' : '#0f172a');
      doc.font(!isSub31 && idx === rows.length - 1 ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5);
      doc.text(v, tableX + col1W + 7, y + 6, {
        width: col2W - 14,
        align: isAmount ? 'right' : 'left'
      });

      y += rowH;
    }

    y += 14;

    // Recuadro Información adicional (opcional)
    const infoParts = [
      `Línea de Financiamiento: ${cdp.linea_codigo ? `[${cdp.linea_codigo}] ` : ''}${cdp.linea_nombre || '-'}`,
      `Departamento / Unidad Solicitante: ${cdp.departamento_nombre || '-'}`
    ];
    if (cdp.glosa) infoParts.push(`Glosa: ${cdp.glosa}`);
    if (cdp.orden_compra) infoParts.push(`Orden de Compra vinculada: ${cdp.orden_compra}${cdp.monto_oc ? ` ($ ${formatCLP(cdp.monto_oc)})` : ''}`);
    if (cdp.informacion_adicional) infoParts.push(`Observaciones adicionales: ${cdp.informacion_adicional}`);
    const infoText = infoParts.join('\n');

    doc.font('Helvetica').fontSize(8.5);
    const infoH = Math.max(46, doc.heightOfString(infoText, { width: tableW - 16 }) + 24);
    doc.rect(tableX, y, tableW, infoH).lineWidth(0.75).strokeColor('#64748b').stroke();
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.5);
    doc.text('Información adicional (opcional):', tableX + 8, y + 6);
    doc.fillColor('#334155').font('Helvetica').fontSize(8.5);
    doc.text(infoText, tableX + 8, y + 19, { width: tableW - 16 });
    y += infoH + 34;

    // Bloque de firma del funcionario competente (CGR numerales 9 y 10)
    const sigCenterX = leftX + contentW / 2;
    doc.moveTo(sigCenterX - 130, y).lineTo(sigCenterX + 130, y).lineWidth(0.8).strokeColor('#0f172a').stroke();
    y += 6;

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10);
    doc.text(cdp.snapshot_firmante_nombre || 'DIRECTOR(A) DE ADMINISTRACIÓN Y FINANZAS', leftX + 20, y, {
      width: contentW - 40,
      align: 'center'
    });
    y += 13;

    doc.fillColor('#334155').font('Helvetica').fontSize(9);
    doc.text(
      `${cdp.snapshot_firmante_cargo || 'Director de Administración y Finanzas'} · Calidad Jurídica: ${calidadLabel(cdp.snapshot_firmante_calidad)}`,
      leftX + 20,
      y,
      { width: contentW - 40, align: 'center' }
    );
    y += 12;

    doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(8);
    doc.text('FIRMA FÍSICA O ELECTRÓNICA AVANZADA', leftX + 20, y, {
      width: contentW - 40,
      align: 'center'
    });
    y += 18;

    // Cerrar marco exterior oficial CGR
    doc.rect(leftX, frameStartY, contentW, y - frameStartY).lineWidth(1).strokeColor('#0f172a').stroke();

    // Bloque de verificación electrónica + QR al pie
    const footerY = Math.max(y + 12, doc.page.height - 118);
    doc.image(qrBuffer, leftX, footerY, { width: 62, height: 62 });

    doc.fillColor('#016098').font('Helvetica-Bold').fontSize(8.5);
    doc.text('VERIFICACIÓN DE AUTENTICIDAD DOCUMENTAL CMDS', leftX + 72, footerY + 4);
    doc.fillColor('#334155').font('Helvetica').fontSize(8);
    doc.text(`Código de verificación: ${cdp.codigo_verificacion || 'BORRADOR'}`, leftX + 72, footerY + 17);
    doc.text(`Estado del documento: ${cdp.estado}`, leftX + 72, footerY + 29);
    doc.text(`Validar en: ${verifyUrl}`, leftX + 72, footerY + 41, { width: contentW - 72 });
    doc.fillColor('#64748b').font('Helvetica').fontSize(7.5);
    doc.text(
      `${config.nombre_entidad} · ${config.direccion_pie} · Fono ${config.fono_pie} · ${config.sitio_web}`,
      leftX + 72,
      footerY + 54,
      { width: contentW - 72 }
    );

    doc.end();
  });
}

module.exports = {
  generateCdpPdfBuffer
};
