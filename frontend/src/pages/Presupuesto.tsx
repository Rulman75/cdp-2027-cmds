import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  ArrowUpDown,
  History,
  FileSpreadsheet,
  Upload,
  RefreshCw,
  Trash2
} from 'lucide-react';
import { api, formatCLP, formatDate, getStoredUser } from '../api';
import SearchableSelect from '../components/SearchableSelect';

export default function Presupuesto({ anioActivo }: { anioActivo: number }) {
  const user = getStoredUser();
  const canEdit = user && ['ADMIN_SISTEMA', 'DAF', 'PRESUPUESTO'].includes(user.rol);

  const [partidas, setPartidas] = useState<any[]>([]);
  const [catalogos, setCatalogos] = useState<any>({ lineas: [], imputaciones: [] });
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filtros
  const [lineaFilter, setLineaFilter] = useState('');
  const [subFilter, setSubFilter] = useState('');

  // Modal Nueva Partida
  const [showNew, setShowNew] = useState(false);
  const [newForm, setNewForm] = useState({ linea_financiamiento_id: '', imputacion_id: '', monto_inicial: '', observacion: '' });

  // Modal Modificación Presupuestaria
  const [modPartida, setModPartida] = useState<any>(null);
  const [modForm, setModForm] = useState({ tipo: 'AUMENTO', monto: '', documento_respaldo: '', observacion: '' });

  // Modal Kardex
  const [kardexData, setKardexData] = useState<any>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ anio: String(anioActivo) });
      if (lineaFilter) params.set('linea_id', lineaFilter);
      if (subFilter) params.set('subtitulo', subFilter);
      const [pRes, cRes] = await Promise.all([
        api.get(`/presupuestos?${params.toString()}`),
        api.get('/mantenedores/catalogos')
      ]);
      setPartidas(pRes.data.data || []);
      setCatalogos(cRes.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [anioActivo, lineaFilter, subFilter]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleCreatePartida = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.post('/presupuestos', {
        anio: anioActivo,
        linea_financiamiento_id: Number(newForm.linea_financiamiento_id),
        imputacion_id: Number(newForm.imputacion_id),
        monto_inicial: Number(newForm.monto_inicial),
        observacion: newForm.observacion
      });
      setMsg({ type: 'ok', text: res.data.message });
      setShowNew(false);
      setNewForm({ linea_financiamiento_id: '', imputacion_id: '', monto_inicial: '', observacion: '' });
      fetchAll();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error al crear partida.' });
    }
  };

  const handleApplyMod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modPartida) return;
    setMsg(null);
    try {
      const res = await api.post(`/presupuestos/${modPartida.id}/modificaciones`, {
        ...modForm,
        monto: Number(modForm.monto)
      });
      setMsg({ type: 'ok', text: res.data.message });
      setModPartida(null);
      setModForm({ tipo: 'AUMENTO', monto: '', documento_respaldo: '', observacion: '' });
      fetchAll();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error al aplicar modificación.' });
    }
  };

  const openKardex = async (p: any) => {
    try {
      const res = await api.get(`/presupuestos/${p.id}/kardex`);
      setKardexData(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDownloadTemplate = async () => {
    const res = await api.get('/presupuestos/plantilla-excel', { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `plantilla_presupuesto_cdp_${anioActivo}.xlsx`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(null);
    const fd = new FormData();
    fd.append('archivo', file);
    try {
      const res = await api.post('/presupuestos/importar-excel', fd);
      setMsg({ type: 'ok', text: res.data.message });
      fetchAll();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error importando Excel.' });
    }
    e.target.value = '';
  };

  const handleSyncFromPac = async () => {
    if (!window.confirm(`¿Sincronizar el Presupuesto ${anioActivo} desde el Plan Anual de Compras (PAC ${anioActivo})?`)) return;
    setMsg(null);
    try {
      const res = await api.post('/pac/sincronizar-presupuesto', { anio: anioActivo, reemplazar_sin_cdp: true });
      setMsg({ type: 'ok', text: res.data.message });
      fetchAll();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error sincronizando desde PAC.' });
    }
  };

  const handleDeletePartida = async (p: any) => {
    if (!window.confirm(`¿Eliminar la partida [${p.linea_codigo}] ${p.imputacion_codigo}?`)) return;
    setMsg(null);
    try {
      const res = await api.delete(`/presupuestos/${p.id}`);
      setMsg({ type: 'ok', text: res.data.message });
      fetchAll();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error eliminando partida.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-slate-800">
            Control Presupuestario por Línea e Imputación ({anioActivo})
          </h1>
          <p className="text-xs text-slate-500">
            Carga de presupuesto inicial, modificaciones presupuestarias (decretos/resoluciones), carga masiva Excel y Kardex de movimientos.
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleSyncFromPac}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> Sincronizar desde PAC {anioActivo}
            </button>
            <button
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Plantilla Excel
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#016098] text-[#016098] hover:bg-sky-50 text-xs font-bold cursor-pointer">
              <Upload className="w-4 h-4" /> Importar Excel
              <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImportExcel} />
            </label>
            <button
              onClick={() => setShowNew(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#016098] hover:bg-[#024a8d] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Cargar Partida
            </button>
          </div>
        )}
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex justify-between ${
            msg.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{msg.text}</span>
          <button onClick={() => setMsg(null)} className="underline cursor-pointer">Cerrar</button>
        </div>
      )}

      {/* Filtros */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-wrap gap-3">
        <select
          value={lineaFilter}
          onChange={e => setLineaFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white min-w-[240px]"
        >
          <option value="">Todas las Líneas de Financiamiento</option>
          {(catalogos.lineas || []).map((l: any) => (
            <option key={l.id} value={l.id}>[{l.codigo}] {l.nombre}</option>
          ))}
        </select>
        <select
          value={subFilter}
          onChange={e => setSubFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
        >
          <option value="">Todos los Subtítulos</option>
          <option value="22">Subtítulo 22</option>
          <option value="24">Subtítulo 24</option>
          <option value="29">Subtítulo 29</option>
          <option value="31">Subtítulo 31</option>
          <option value="33">Subtítulo 33</option>
        </select>
      </div>

      {/* Tabla Partidas */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Cargando presupuesto {anioActivo}...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Línea de Financiamiento</th>
                  <th className="px-4 py-3">Imputación</th>
                  <th className="px-4 py-3 text-right">Inicial</th>
                  <th className="px-4 py-3 text-right">Modif.</th>
                  <th className="px-4 py-3 text-right">Vigente</th>
                  <th className="px-4 py-3 text-right">Reservado</th>
                  <th className="px-4 py-3 text-right">Comprometido</th>
                  <th className="px-4 py-3 text-right">Disponible</th>
                  <th className="px-4 py-3">Ejecución</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {partidas.map(p => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-800">{p.linea_nombre}</p>
                      <p className="text-[10px] text-slate-400">{p.linea_codigo} · {p.linea_sector}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono font-bold text-[#016098]">{p.imputacion_codigo}</span>
                      <p className="text-[11px] text-slate-500 max-w-[200px] truncate">{p.imputacion_nombre}</p>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">{formatCLP(p.monto_inicial)}</td>
                    <td className={`px-4 py-3 text-right font-semibold ${p.modificaciones_netas >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {p.modificaciones_netas >= 0 ? '+' : ''}{formatCLP(p.modificaciones_netas)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-800">{formatCLP(p.monto_vigente)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-amber-600">{formatCLP(p.monto_reservado)}</td>
                    <td className="px-4 py-3 text-right font-bold text-[#016098]">{formatCLP(p.monto_comprometido)}</td>
                    <td className="px-4 py-3 text-right font-extrabold text-emerald-700">{formatCLP(p.saldo_disponible)}</td>
                    <td className="px-4 py-3 w-28">
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 bg-slate-200 h-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${p.porcentaje_ejecucion >= 85 ? 'bg-[#EB567F]' : 'bg-[#016098]'}`}
                            style={{ width: `${Math.min(100, p.porcentaje_ejecucion)}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-600">{p.porcentaje_ejecucion}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      {canEdit && (
                        <button
                          onClick={() => setModPartida(p)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-50 hover:bg-sky-100 text-[#016098] font-bold cursor-pointer"
                          title="Modificar presupuesto"
                        >
                          <ArrowUpDown className="w-3.5 h-3.5" /> Modif.
                        </button>
                      )}
                      <button
                        onClick={() => openKardex(p)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                        title="Ver Kardex"
                      >
                        <History className="w-3.5 h-3.5" /> Kardex
                      </button>
                      {canEdit && p.monto_comprometido === 0 && p.monto_reservado === 0 && (
                        <button
                          onClick={() => handleDeletePartida(p)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-[#EB567F] font-bold cursor-pointer"
                          title="Eliminar partida"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Nueva Partida */}
      {showNew && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#016098]">Cargar Nueva Partida Presupuestaria ({anioActivo})</h3>
            <form onSubmit={handleCreatePartida} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Línea de Financiamiento *</label>
                <SearchableSelect
                  required
                  value={newForm.linea_financiamiento_id}
                  onChange={val => setNewForm({ ...newForm, linea_financiamiento_id: val })}
                  placeholder="Escriba para buscar línea de financiamiento..."
                  emptyText="No se encontraron líneas."
                  options={(catalogos.lineas || [])
                    .filter((l: any) => l.activo)
                    .map((l: any) => ({
                      value: String(l.id),
                      badge: l.codigo,
                      secondaryBadge: l.sector,
                      label: `[${l.codigo}] ${l.nombre}`,
                      searchText: `${l.codigo} ${l.nombre} ${l.sector || ''}`
                    }))}
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Imputación Presupuestaria (CGR) *</label>
                <SearchableSelect
                  required
                  value={newForm.imputacion_id}
                  onChange={val => setNewForm({ ...newForm, imputacion_id: val })}
                  placeholder="Escriba código (ej. 22-04-009) o nombre de asignación..."
                  emptyText="No se encontraron imputaciones."
                  options={(catalogos.imputaciones || [])
                    .filter((i: any) => i.activo)
                    .map((i: any) => ({
                      value: String(i.id),
                      badge: i.codigo_completo,
                      label: `${i.codigo_completo} — ${i.nombre}`,
                      searchText: `${i.codigo_completo} ${i.nombre} ${i.subtitulo || ''}`
                    }))}
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Presupuesto Inicial (CLP) *</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={newForm.monto_inicial}
                  onChange={e => setNewForm({ ...newForm, monto_inicial: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Observación</label>
                <input
                  type="text"
                  value={newForm.observacion}
                  onChange={e => setNewForm({ ...newForm, observacion: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowNew(false)} className="px-4 py-2 rounded-lg border border-slate-300 font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#016098] text-white font-bold cursor-pointer">Guardar Partida</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Modificación Presupuestaria */}
      {modPartida && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div>
              <h3 className="text-base font-extrabold text-[#016098]">Modificación Presupuestaria</h3>
              <p className="text-xs text-slate-500">
                {modPartida.linea_nombre} · <strong>{modPartida.imputacion_codigo}</strong> (Disponible actual: {formatCLP(modPartida.saldo_disponible)})
              </p>
            </div>
            <form onSubmit={handleApplyMod} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tipo *</label>
                  <select
                    value={modForm.tipo}
                    onChange={e => setModForm({ ...modForm, tipo: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="AUMENTO">Aumento Presupuestario (+)</option>
                    <option value="DISMINUCION">Disminución Presupuestaria (-)</option>
                    <option value="TRASPASO_ENTRADA">Traspaso Entrada (+)</option>
                    <option value="TRASPASO_SALIDA">Traspaso Salida (-)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Monto (CLP) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={modForm.monto}
                    onChange={e => setModForm({ ...modForm, monto: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Documento Respaldo (Decreto / Resolución / Acuerdo)</label>
                <input
                  type="text"
                  required
                  value={modForm.documento_respaldo}
                  onChange={e => setModForm({ ...modForm, documento_respaldo: e.target.value })}
                  placeholder="Ej: Acuerdo Directorio N° 12/2027"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Observación</label>
                <input
                  type="text"
                  value={modForm.observacion}
                  onChange={e => setModForm({ ...modForm, observacion: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModPartida(null)} className="px-4 py-2 rounded-lg border border-slate-300 font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#016098] text-white font-bold cursor-pointer">Aplicar Modificación</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Kardex */}
      {kardexData && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-3xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="text-base font-extrabold text-[#016098]">
                Kardex Presupuestario — {kardexData.partida.linea_nombre} ({kardexData.partida.imputacion_codigo})
              </h3>
              <p className="text-xs text-slate-500">
                Vigente: {formatCLP(kardexData.partida.monto_vigente)} · Reservado: {formatCLP(kardexData.partida.monto_reservado)} · Comprometido: {formatCLP(kardexData.partida.monto_comprometido)} · <strong>Disponible: {formatCLP(kardexData.partida.saldo_disponible)}</strong>
              </p>
            </div>
            <div className="flex-1 overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[10px]">
                  <tr>
                    <th className="px-3 py-2">Fecha</th>
                    <th className="px-3 py-2">Movimiento</th>
                    <th className="px-3 py-2">Detalle</th>
                    <th className="px-3 py-2 text-right">Monto</th>
                    <th className="px-3 py-2 text-right">Saldo Disp.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {kardexData.movimientos.map((m: any) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 text-slate-500 whitespace-nowrap">{formatDate(m.created_at)}</td>
                      <td className="px-3 py-2 font-bold text-[#016098] whitespace-nowrap">{m.tipo_movimiento}</td>
                      <td className="px-3 py-2 text-slate-700">{m.detalle}</td>
                      <td className={`px-3 py-2 text-right font-bold whitespace-nowrap ${m.monto >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {m.monto >= 0 ? '+' : ''}{formatCLP(m.monto)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-800 whitespace-nowrap">
                        {formatCLP(m.saldo_resultante)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end pt-2 border-t border-slate-200">
              <button onClick={() => setKardexData(null)} className="px-4 py-2 rounded-lg bg-[#016098] text-white text-xs font-bold cursor-pointer">
                Cerrar Kardex
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
