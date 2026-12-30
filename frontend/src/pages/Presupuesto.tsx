import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Plus,
  ArrowUpDown,
  History,
  FileSpreadsheet,
  Upload,
  RefreshCw,
  Trash2,
  Search,
  RotateCcw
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
  const [searchFilter, setSearchFilter] = useState('');
  const [lineaFilter, setLineaFilter] = useState('');
  const [imputacionFilter, setImputacionFilter] = useState('');
  const [sectorFilter, setSectorFilter] = useState('');
  const [subFilter, setSubFilter] = useState('');
  const [estadoSaldoFilter, setEstadoSaldoFilter] = useState('');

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
  }, [anioActivo]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const hasActiveFilters = Boolean(
    searchFilter.trim() || lineaFilter || imputacionFilter || sectorFilter || subFilter || estadoSaldoFilter
  );

  const clearFilters = () => {
    setSearchFilter('');
    setLineaFilter('');
    setImputacionFilter('');
    setSectorFilter('');
    setSubFilter('');
    setEstadoSaldoFilter('');
  };

  const partidasFiltradas = useMemo(() => {
    const q = searchFilter
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    return partidas.filter(p => {
      if (lineaFilter && String(p.linea_financiamiento_id) !== lineaFilter) return false;
      if (imputacionFilter && String(p.imputacion_codigo) !== imputacionFilter) return false;
      if (sectorFilter && String(p.linea_sector || '').toUpperCase() !== sectorFilter) return false;
      if (subFilter && String(p.subtitulo) !== subFilter) return false;

      if (estadoSaldoFilter === 'CON_SALDO' && !(p.saldo_disponible > 0)) return false;
      if (estadoSaldoFilter === 'SIN_SALDO' && !(p.saldo_disponible <= 0)) return false;
      if (estadoSaldoFilter === 'CON_MOV' && !((p.monto_reservado || 0) > 0 || (p.monto_comprometido || 0) > 0)) return false;
      if (estadoSaldoFilter === 'ALERTA_85' && !((p.porcentaje_ejecucion || 0) >= 85)) return false;

      if (q) {
        const hay = `${p.linea_codigo} ${p.linea_nombre} ${p.linea_sector} ${p.imputacion_codigo} ${p.imputacion_nombre} ${p.subtitulo}`
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        if (!q.split(/\s+/).every(t => hay.includes(t))) return false;
      }
      return true;
    });
  }, [partidas, searchFilter, lineaFilter, imputacionFilter, sectorFilter, subFilter, estadoSaldoFilter]);

  const totalesFiltrados = useMemo(() => {
    return partidasFiltradas.reduce(
      (acc, p) => ({
        inicial: acc.inicial + Number(p.monto_inicial || 0),
        modif: acc.modif + Number(p.modificaciones_netas || 0),
        vigente: acc.vigente + Number(p.monto_vigente || 0),
        reservado: acc.reservado + Number(p.monto_reservado || 0),
        comprometido: acc.comprometido + Number(p.monto_comprometido || 0),
        disponible: acc.disponible + Number(p.saldo_disponible || 0)
      }),
      { inicial: 0, modif: 0, vigente: 0, reservado: 0, comprometido: 0, disponible: 0 }
    );
  }, [partidasFiltradas]);

  // Imputaciones únicas presentes en el presupuesto del año (ordenadas por código)
  const imputacionesOpciones = useMemo(() => {
    const map = new Map<string, { codigo: string; nombre: string; subtitulo: string }>();
    partidas.forEach(p => {
      if (p.imputacion_codigo && !map.has(p.imputacion_codigo)) {
        map.set(p.imputacion_codigo, {
          codigo: p.imputacion_codigo,
          nombre: p.imputacion_nombre,
          subtitulo: p.subtitulo
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.codigo.localeCompare(b.codigo));
  }, [partidas]);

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
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {/* Búsqueda rápida */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchFilter}
              onChange={e => setSearchFilter(e.target.value)}
              placeholder="Buscar por código, asignación o línea..."
              className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#016098]"
            />
          </div>

          {/* Filtro por Imputación (buscador predictivo) */}
          <SearchableSelect
            value={imputacionFilter}
            onChange={setImputacionFilter}
            placeholder="Filtrar por Imputación (ej. 22-04-009)..."
            emptyText="No hay imputaciones con ese criterio."
            options={imputacionesOpciones.map(imp => ({
              value: imp.codigo,
              badge: imp.codigo,
              label: `${imp.codigo} — ${imp.nombre}`,
              searchText: `${imp.codigo} ${imp.nombre} subt ${imp.subtitulo}`
            }))}
          />

          {/* Filtro por Línea de Financiamiento (buscador predictivo) */}
          <SearchableSelect
            value={lineaFilter}
            onChange={setLineaFilter}
            placeholder="Todas las Líneas de Financiamiento..."
            emptyText="No hay líneas con ese criterio."
            options={(catalogos.lineas || []).map((l: any) => ({
              value: String(l.id),
              badge: l.codigo,
              secondaryBadge: l.sector,
              label: `[${l.codigo}] ${l.nombre}`,
              searchText: `${l.codigo} ${l.nombre} ${l.sector || ''}`
            }))}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={sectorFilter}
            onChange={e => setSectorFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="">Todos los Sectores</option>
            <option value="ADMINISTRACION">ADMINISTRACION</option>
            <option value="SALUD">SALUD</option>
            <option value="TRANSVERSAL">TRANSVERSAL</option>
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

          <select
            value={estadoSaldoFilter}
            onChange={e => setEstadoSaldoFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
          >
            <option value="">Estado de Saldo / Ejecución (Todos)</option>
            <option value="CON_SALDO">Con Saldo Disponible (&gt; $0)</option>
            <option value="SIN_SALDO">Sin Saldo / Agotadas ($0)</option>
            <option value="CON_MOV">Con Movimientos CDP (Reservado o Comprometido)</option>
            <option value="ALERTA_85">Alerta de Ejecución (≥ 85%)</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Limpiar filtros
            </button>
          )}

          <div className="ml-auto text-xs text-slate-500 font-semibold">
            Mostrando <span className="text-[#016098] font-extrabold">{partidasFiltradas.length}</span> de {partidas.length} partidas
          </div>
        </div>
      </div>

      {/* Tabla Partidas */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Cargando presupuesto {anioActivo}...</div>
        ) : partidasFiltradas.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No se encontraron partidas presupuestarias con los filtros aplicados.
          </div>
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
                {partidasFiltradas.map(p => (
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
              <tfoot className="bg-slate-100/90 border-t-2 border-slate-200 font-extrabold text-xs">
                <tr>
                  <td colSpan={2} className="px-4 py-3 text-[#016098]">
                    TOTAL {hasActiveFilters ? 'FILTRADO' : 'PRESUPUESTO'} ({partidasFiltradas.length} partidas)
                  </td>
                  <td className="px-4 py-3 text-right text-slate-700">{formatCLP(totalesFiltrados.inicial)}</td>
                  <td className={`px-4 py-3 text-right ${totalesFiltrados.modif >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {totalesFiltrados.modif >= 0 ? '+' : ''}{formatCLP(totalesFiltrados.modif)}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-900">{formatCLP(totalesFiltrados.vigente)}</td>
                  <td className="px-4 py-3 text-right text-amber-700">{formatCLP(totalesFiltrados.reservado)}</td>
                  <td className="px-4 py-3 text-right text-[#016098]">{formatCLP(totalesFiltrados.comprometido)}</td>
                  <td className="px-4 py-3 text-right text-emerald-700">{formatCLP(totalesFiltrados.disponible)}</td>
                  <td colSpan={2} className="px-4 py-3 text-right text-slate-600">
                    {totalesFiltrados.vigente > 0
                      ? `${Math.round(((totalesFiltrados.comprometido + totalesFiltrados.reservado) / totalesFiltrados.vigente) * 1000) / 10}%`
                      : '0%'}
                  </td>
                </tr>
              </tfoot>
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
