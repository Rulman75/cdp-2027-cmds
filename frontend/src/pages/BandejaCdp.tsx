import React, { useEffect, useState, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  FilePlus2,
  FileDown,
  Search,
  CheckCircle2,
  XCircle,
  Ban,
  Eye,
  ShoppingCart
} from 'lucide-react';
import { api, formatCLP, formatDate, estadoBadge, getStoredUser } from '../api';

export default function BandejaCdp({ anioActivo }: { anioActivo: number }) {
  const user = getStoredUser();
  const location = useLocation();
  const [cdps, setCdps] = useState<any[]>([]);
  const [catalogos, setCatalogos] = useState<any>({ lineas: [], departamentos: [], firmantes: [] });
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<string>((location.state as any)?.flash || '');

  // Filtros
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('');
  const [lineaId, setLineaId] = useState('');
  const [subtitulo, setSubtitulo] = useState('');

  // Modal detalle / acción
  const [selected, setSelected] = useState<any>(null);
  const [detailData, setDetailData] = useState<any>(null);
  const [obsAction, setObsAction] = useState('');
  const [firmanteId, setFirmanteId] = useState('');
  const [ocInput, setOcInput] = useState('');
  const [montoOcInput, setMontoOcInput] = useState('');
  const [resubmitForm, setResubmitForm] = useState({ nombre_proyecto: '', monto_solicitado: '', glosa: '', informacion_adicional: '' });
  const [actionErr, setActionErr] = useState('');

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ anio: String(anioActivo) });
      if (q) params.set('q', q);
      if (estado) params.set('estado', estado);
      if (lineaId) params.set('linea_id', lineaId);
      if (subtitulo) params.set('subtitulo', subtitulo);
      const [cRes, catRes] = await Promise.all([
        api.get(`/cdp?${params.toString()}`),
        api.get('/mantenedores/catalogos')
      ]);
      setCdps(cRes.data.data || []);
      setCatalogos(catRes.data);
      const titular = (catRes.data.firmantes || []).find((f: any) => f.es_titular) || catRes.data.firmantes?.[0];
      if (titular && !firmanteId) setFirmanteId(String(titular.id));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [anioActivo, q, estado, lineaId, subtitulo]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const openDetail = async (cdp: any) => {
    setSelected(cdp);
    setObsAction('');
    setActionErr('');
    setOcInput(cdp.orden_compra || '');
    setMontoOcInput(cdp.monto_oc ? String(cdp.monto_oc) : '');
    setResubmitForm({
      nombre_proyecto: cdp.nombre_proyecto || '',
      monto_solicitado: String(cdp.monto_solicitado || ''),
      glosa: cdp.glosa || '',
      informacion_adicional: cdp.informacion_adicional || ''
    });
    try {
      const res = await api.get(`/cdp/${cdp.id}`);
      setDetailData(res.data);
    } catch {
      setDetailData(null);
    }
  };

  const handleDownloadPdf = async (cdp: any) => {
    try {
      const res = await api.get(`/cdp/${cdp.id}/pdf`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      window.open(url, '_blank');
    } catch (err: any) {
      alert(err.response?.data?.message || 'No se pudo generar el PDF.');
    }
  };

  const handleRevisarPpto = async (accion: 'ACEPTAR' | 'OBSERVAR' | 'RECHAZAR') => {
    if (!selected) return;
    setActionErr('');
    try {
      const res = await api.put(`/cdp/${selected.id}/revisar-ppto`, { accion, observacion: obsAction });
      setFlash(res.data.message);
      setSelected(null);
      fetchList();
    } catch (err: any) {
      setActionErr(err.response?.data?.message || 'Error al procesar revisión.');
    }
  };

  const handleAprobarDaf = async (accion: 'APROBAR' | 'OBSERVAR' | 'RECHAZAR') => {
    if (!selected) return;
    setActionErr('');
    try {
      const res = await api.put(`/cdp/${selected.id}/aprobar-daf`, {
        accion,
        observacion: obsAction,
        firmante_id: firmanteId ? Number(firmanteId) : undefined
      });
      setFlash(res.data.message);
      setSelected(null);
      fetchList();
    } catch (err: any) {
      setActionErr(err.response?.data?.message || 'Error al procesar aprobación DAF.');
    }
  };

  const handleReenviarObservado = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setActionErr('');
    try {
      const res = await api.put(`/cdp/${selected.id}/reenviar`, {
        ...resubmitForm,
        monto_solicitado: Number(resubmitForm.monto_solicitado || 0)
      });
      setFlash(res.data.message);
      setSelected(null);
      fetchList();
    } catch (err: any) {
      setActionErr(err.response?.data?.message || 'Error reenviando solicitud.');
    }
  };

  const handleAnular = async () => {
    if (!selected) return;
    setActionErr('');
    try {
      const res = await api.put(`/cdp/${selected.id}/anular`, { motivo: obsAction });
      setFlash(res.data.message);
      setSelected(null);
      fetchList();
    } catch (err: any) {
      setActionErr(err.response?.data?.message || 'Error al anular.');
    }
  };

  const handleSaveOc = async () => {
    if (!selected) return;
    setActionErr('');
    try {
      const res = await api.put(`/cdp/${selected.id}/orden-compra`, {
        orden_compra: ocInput,
        monto_oc: montoOcInput ? Number(montoOcInput) : null
      });
      setFlash(res.data.message);
      setSelected(null);
      fetchList();
    } catch (err: any) {
      setActionErr(err.response?.data?.message || 'Error al vincular OC.');
    }
  };

  const canPpto = user && ['ADMIN_SISTEMA', 'PRESUPUESTO', 'DAF'].includes(user.rol);
  const canDaf = user && ['ADMIN_SISTEMA', 'DAF'].includes(user.rol);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">
            Bandeja de Certificados de Disponibilidad Presupuestaria ({anioActivo})
          </h1>
          <p className="text-xs text-slate-500">
            Flujo de visación Presupuesto → DAF, trazabilidad completa y descarga de PDF oficial formato CGR IN4/2026.
          </p>
        </div>
        {user?.rol !== 'VISUALIZADOR' && (
          <Link
            to="/cdp/nuevo"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#39BABD] hover:bg-[#2da3a6] text-white text-xs font-bold shadow-sm"
          >
            <FilePlus2 className="w-4 h-4" />
            Nuevo Certificado CDP
          </Link>
        )}
      </div>

      {flash && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>{flash}</span>
          <button onClick={() => setFlash('')} className="underline ml-3 cursor-pointer">Cerrar</button>
        </div>
      )}

      {/* Filtros */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Buscar proyecto, folio CDP u OC..."
            className="pl-9 w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
          />
        </div>
        <select
          value={estado}
          onChange={e => setEstado(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
        >
          <option value="">Todos los Estados</option>
          <option value="INGRESADO">Ingresado (Reservado)</option>
          <option value="ACEPTADO_PPTO">Visado Presupuesto</option>
          <option value="APROBADO_DAF">Aprobado DAF · Emitido</option>
          <option value="OBSERVADO_PPTO">Observado Presupuesto (Editable)</option>
          <option value="OBSERVADO_DAF">Observado DAF (Editable)</option>
          <option value="RECHAZADO_PPTO">Rechazado Presupuesto</option>
          <option value="RECHAZADO_DAF">Rechazado DAF</option>
          <option value="ANULADO">Anulado</option>
        </select>
        <select
          value={lineaId}
          onChange={e => setLineaId(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
        >
          <option value="">Todas las Líneas</option>
          {(catalogos.lineas || []).map((l: any) => (
            <option key={l.id} value={l.id}>[{l.codigo}] {l.nombre}</option>
          ))}
        </select>
        <select
          value={subtitulo}
          onChange={e => setSubtitulo(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
        >
          <option value="">Todos los Subtítulos</option>
          <option value="22">Subtítulo 22 (Bienes y Servicios)</option>
          <option value="24">Subtítulo 24 (Transf. Corrientes)</option>
          <option value="29">Subtítulo 29 (Activos No Financieros)</option>
          <option value="31">Subtítulo 31 (Iniciativas Inversión)</option>
          <option value="33">Subtítulo 33 (Transf. Capital)</option>
        </select>
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Cargando certificados...</div>
        ) : cdps.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No se encontraron certificados con los filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">N° / Código</th>
                  <th className="px-4 py-3">Proyecto / Iniciativa</th>
                  <th className="px-4 py-3">Departamento</th>
                  <th className="px-4 py-3">Línea / Imputación</th>
                  <th className="px-4 py-3 text-right">Monto</th>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cdps.map(c => {
                  const badge = estadoBadge(c.estado);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-bold text-[#016098] whitespace-nowrap">
                        {c.codigo_certificado || `SOL-${c.id}`}
                        {c.formato_cgr === 'SUBTITULO_31' && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[9px]">SUB 31</span>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="font-semibold text-slate-800 truncate" title={c.nombre_proyecto}>
                          {c.nombre_proyecto}
                        </p>
                        {c.orden_compra && (
                          <p className="text-[10px] text-slate-500">OC: {c.orden_compra}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-[160px] truncate">{c.departamento_nombre}</td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        <span className="font-bold text-slate-700">{c.linea_codigo}</span>
                        <span className="text-slate-400 mx-1">·</span>
                        <span className="font-mono">{c.imputacion_codigo}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-slate-800 whitespace-nowrap">
                        {formatCLP(c.monto_solicitado)}
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {formatDate(c.fecha_emision || c.fecha_solicitud)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          onClick={() => openDetail(c)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Gestionar
                        </button>
                        {['APROBADO_DAF', 'ANULADO'].includes(c.estado) && (
                          <button
                            onClick={() => handleDownloadPdf(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#016098] hover:bg-[#024a8d] text-white font-bold cursor-pointer"
                          >
                            <FileDown className="w-3.5 h-3.5" /> PDF CGR
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Gestión / Trazabilidad */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full p-6 border border-slate-200 space-y-4 my-8">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <p className="text-[11px] font-bold text-[#39BABD] uppercase">
                  {selected.codigo_certificado || `Solicitud CDP #${selected.id}`} · {selected.formato_cgr}
                </p>
                <h3 className="text-base font-extrabold text-slate-800">{selected.nombre_proyecto}</h3>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${estadoBadge(selected.estado).cls}`}>
                {estadoBadge(selected.estado).label}
              </span>
            </div>

            {actionErr && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {actionErr}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div><span className="text-slate-400 block">Línea de Financiamiento</span><strong>{selected.linea_nombre}</strong></div>
              <div><span className="text-slate-400 block">Imputación Presupuestaria</span><strong className="font-mono">{selected.imputacion_codigo} — {selected.imputacion_nombre}</strong></div>
              <div><span className="text-slate-400 block">Departamento</span><strong>{selected.departamento_nombre}</strong></div>
              <div><span className="text-slate-400 block">Monto Solicitado / Acto</span><strong className="text-[#016098] text-sm">{formatCLP(selected.monto_solicitado)}</strong></div>
              {selected.snapshot_saldo_final !== null && selected.snapshot_saldo_final !== undefined && (
                <>
                  <div><span className="text-slate-400 block">Presupuesto Total (Snapshot CGR)</span><strong>{formatCLP(selected.snapshot_monto_total)}</strong></div>
                  <div><span className="text-slate-400 block">Saldo Final Certificado</span><strong className="text-emerald-700">{formatCLP(selected.snapshot_saldo_final)}</strong></div>
                </>
              )}
              {selected.codigo_inversion && (
                <div className="col-span-2">
                  <span className="text-slate-400 block">Iniciativa de Inversión (Subtítulo 31)</span>
                  <strong>{selected.tipo_codigo_inversion} {selected.codigo_inversion} · Compromisos futuros: {formatCLP(selected.total_compromisos_futuros)}</strong>
                </div>
              )}
            </div>

            {/* Acciones de flujo según estado y rol */}
            {selected.estado === 'INGRESADO' && canPpto && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                <p className="text-xs font-bold text-amber-900">Etapa 1 — Revisión Área Presupuesto</p>
                <textarea
                  rows={2}
                  value={obsAction}
                  onChange={e => setObsAction(e.target.value)}
                  placeholder="Observación de Presupuesto (obligatoria si rechaza)..."
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg text-xs bg-white"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleRevisarPpto('ACEPTAR')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#016098] text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Visar y Notificar a DAF
                  </button>
                  <button
                    onClick={() => handleRevisarPpto('OBSERVAR')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Devolver para Modificar
                  </button>
                  <button
                    onClick={() => handleRevisarPpto('RECHAZAR')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EB567F] text-white text-xs font-bold cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> Rechazo Definitivo
                  </button>
                </div>
              </div>
            )}

            {['ACEPTADO_PPTO', 'INGRESADO'].includes(selected.estado) && canDaf && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                <p className="text-xs font-bold text-emerald-900">
                  Etapa 2 — Aprobación DAF y Emisión Oficial (Asigna Correlativo Anual CGR)
                </p>
                <select
                  value={firmanteId}
                  onChange={e => setFirmanteId(e.target.value)}
                  className="w-full px-3 py-2 border border-emerald-300 rounded-lg text-xs bg-white"
                >
                  {(catalogos.firmantes || []).filter((f: any) => f.activo).map((f: any) => (
                    <option key={f.id} value={f.id}>
                      Firmante: {f.nombre_completo} — {f.cargo} ({f.calidad_juridica})
                    </option>
                  ))}
                </select>
                <textarea
                  rows={2}
                  value={obsAction}
                  onChange={e => setObsAction(e.target.value)}
                  placeholder="Observación DAF (obligatoria si rechaza)..."
                  className="w-full px-3 py-2 border border-emerald-300 rounded-lg text-xs bg-white"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => handleAprobarDaf('APROBAR')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Aprobar DAF y Emitir CDP
                  </button>
                  <button
                    onClick={() => handleAprobarDaf('OBSERVAR')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Devolver para Modificar
                  </button>
                  <button
                    onClick={() => handleAprobarDaf('RECHAZAR')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EB567F] text-white text-xs font-bold cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> Rechazo Definitivo
                  </button>
                </div>
              </div>
            )}

            {/* Corrección y Reenvío si fue devuelto con observaciones */}
            {['OBSERVADO_PPTO', 'OBSERVADO_DAF'].includes(selected.estado) && user?.rol !== 'VISUALIZADOR' && (
              <form onSubmit={handleReenviarObservado} className="p-4 rounded-xl bg-orange-50 border border-orange-200 space-y-3 text-xs">
                <p className="font-extrabold text-orange-900">
                  Solicitud Devuelta con Observaciones — Corregir y Reenviar a Presupuesto
                </p>
                <p className="text-[11px] text-orange-800 bg-white p-2.5 rounded border border-orange-200">
                  <strong>Observación recibida:</strong> {selected.observacion_daf || selected.observacion_ppto || 'Sin detalle'}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <div className="md:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">Proyecto / Concepto *</label>
                    <input
                      required
                      value={resubmitForm.nombre_proyecto}
                      onChange={e => setResubmitForm({ ...resubmitForm, nombre_proyecto: e.target.value })}
                      className="w-full px-3 py-1.5 border border-orange-300 rounded bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Monto (CLP) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      value={resubmitForm.monto_solicitado}
                      onChange={e => setResubmitForm({ ...resubmitForm, monto_solicitado: e.target.value })}
                      className="w-full px-3 py-1.5 border border-orange-300 rounded bg-white font-bold"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input
                    value={resubmitForm.glosa}
                    onChange={e => setResubmitForm({ ...resubmitForm, glosa: e.target.value })}
                    placeholder="Glosa presupuestaria"
                    className="w-full px-3 py-1.5 border border-orange-300 rounded bg-white"
                  />
                  <input
                    value={resubmitForm.informacion_adicional}
                    onChange={e => setResubmitForm({ ...resubmitForm, informacion_adicional: e.target.value })}
                    placeholder="Información adicional"
                    className="w-full px-3 py-1.5 border border-orange-300 rounded bg-white"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#016098] text-white font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Guardar Correcciones y Reenviar a Presupuesto
                </button>
              </form>
            )}

            {selected.estado === 'APROBADO_DAF' && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-2">
                  <p className="text-xs font-bold text-[#016098] flex items-center gap-1.5">
                    <ShoppingCart className="w-4 h-4" /> Vincular Orden de Compra (Mercado Público)
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={ocInput}
                      onChange={e => setOcInput(e.target.value)}
                      placeholder="Ej: 1111614-123-SE27"
                      className="flex-1 px-3 py-1.5 border border-sky-300 rounded text-xs bg-white"
                    />
                    <input
                      type="number"
                      value={montoOcInput}
                      onChange={e => setMontoOcInput(e.target.value)}
                      placeholder="Monto OC"
                      className="w-36 px-3 py-1.5 border border-sky-300 rounded text-xs bg-white"
                    />
                    <button
                      onClick={handleSaveOc}
                      className="px-3 py-1.5 rounded bg-[#016098] text-white text-xs font-bold cursor-pointer"
                    >
                      Guardar OC
                    </button>
                  </div>
                </div>

                {canDaf && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                    <p className="text-xs font-bold text-rose-800">Anulación Controlada (Devuelve saldo, mantiene folio sin reutilizar)</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={obsAction}
                        onChange={e => setObsAction(e.target.value)}
                        placeholder="Motivo obligatorio de anulación..."
                        className="flex-1 px-3 py-1.5 border border-rose-300 rounded text-xs bg-white"
                      />
                      <button
                        onClick={handleAnular}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#EB567F] text-white text-xs font-bold cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" /> Anular CDP
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Historial */}
            {detailData?.historial?.length > 0 && (
              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">Bitácora de Trazabilidad</p>
                <div className="max-h-36 overflow-y-auto space-y-1.5 text-[11px]">
                  {detailData.historial.map((h: any) => (
                    <div key={h.id} className="p-2 rounded bg-slate-50 border border-slate-200 flex justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#016098]">{h.estado_nuevo}</span>
                        <span className="text-slate-500"> · {h.usuario_nombre}: {h.observacion}</span>
                      </div>
                      <span className="text-slate-400 shrink-0">{formatDate(h.created_at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              {['APROBADO_DAF', 'ANULADO'].includes(selected.estado) && (
                <button
                  onClick={() => handleDownloadPdf(selected)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#016098] text-white text-xs font-bold cursor-pointer"
                >
                  <FileDown className="w-4 h-4" /> Descargar PDF CGR IN4/2026
                </button>
              )}
              <button
                onClick={() => setSelected(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
