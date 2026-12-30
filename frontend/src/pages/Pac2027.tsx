import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Upload,
  FilePlus2,
  ShoppingBag,
  CheckCircle2,
  Layers,
  Plus,
  Pencil,
  Trash2,
  X,
  RefreshCw
} from 'lucide-react';
import { api, formatCLP, getStoredUser } from '../api';
import SearchableSelect from '../components/SearchableSelect';

export default function Pac2027({ anioActivo }: { anioActivo: number }) {
  const navigate = useNavigate();
  const user = getStoredUser();
  const canManage = user && ['ADMIN_SISTEMA', 'DAF', 'PRESUPUESTO'].includes(user.rol);

  const [items, setItems] = useState<any[]>([]);
  const [imputaciones, setImputaciones] = useState<any[]>([]);
  const [lineas, setLineas] = useState<any[]>([]);
  const [resumen, setResumen] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [q, setQ] = useState('');
  const [subtitulo, setSubtitulo] = useState('');
  const [lineaFilter, setLineaFilter] = useState('');
  const [estadoCdp, setEstadoCdp] = useState('');

  // Modal Crear / Editar Línea PAC
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({
    linea_pac: '',
    producto_servicio: '',
    imputacion_codigo: '',
    linea_financiamiento_id: '',
    monto_estimado: '',
    cantidad: '1',
    cantidad_oc: '1',
    tipo_compra: 'Procedimiento concursal',
    comentario: ''
  });

  const fetchPac = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ anio: String(anioActivo) });
      if (q) params.set('q', q);
      if (subtitulo) params.set('subtitulo', subtitulo);
      if (lineaFilter) params.set('linea_id', lineaFilter);
      if (estadoCdp) params.set('estado_cdp', estadoCdp);
      const [pacRes, catRes] = await Promise.all([
        api.get(`/pac?${params.toString()}`),
        api.get('/mantenedores/catalogos')
      ]);
      setItems(pacRes.data.data || []);
      setResumen(pacRes.data.resumen || null);
      setImputaciones((catRes.data.imputaciones || []).filter((i: any) => i.activo));
      setLineas((catRes.data.lineas || []).filter((l: any) => l.activo));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [anioActivo, q, subtitulo, lineaFilter, estadoCdp]);

  useEffect(() => {
    fetchPac();
  }, [fetchPac]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      linea_pac: '',
      producto_servicio: '',
      imputacion_codigo: imputaciones[0]?.codigo_completo || '',
      linea_financiamiento_id: String(lineas[0]?.id || ''),
      monto_estimado: '',
      cantidad: '1',
      cantidad_oc: '1',
      tipo_compra: 'Procedimiento concursal',
      comentario: ''
    });
    setModalOpen(true);
  };

  const openEdit = (it: any) => {
    setEditingId(it.id);
    setForm({
      linea_pac: String(it.linea_pac || ''),
      producto_servicio: it.producto_servicio || '',
      imputacion_codigo: it.imputacion_codigo || '',
      linea_financiamiento_id: String(it.linea_financiamiento_id || ''),
      monto_estimado: String(it.monto_estimado ?? ''),
      cantidad: String(it.cantidad || 1),
      cantidad_oc: String(it.cantidad_oc || 1),
      tipo_compra: it.tipo_compra || 'Procedimiento concursal',
      comentario: it.comentario || ''
    });
    setModalOpen(true);
  };

  const handleQuickChangeLinea = async (it: any, nuevaLineaId: string) => {
    try {
      await api.put(`/pac/${it.id}`, { linea_financiamiento_id: Number(nuevaLineaId) });
      fetchPac();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error cambiando línea.' });
    }
  };

  const handleSyncToBudget = async () => {
    if (!window.confirm(`¿Sincronizar las ${resumen?.totalItems || 0} líneas del PAC ${anioActivo} hacia el Presupuesto Anual agrupadas por Línea de Financiamiento + Asignación?`)) return;
    setSyncing(true);
    setMsg(null);
    try {
      const res = await api.post('/pac/sincronizar-presupuesto', { anio: anioActivo, reemplazar_sin_cdp: true });
      setMsg({ type: 'ok', text: res.data.message });
      fetchPac();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error sincronizando presupuesto.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const payload = {
        anio: anioActivo,
        linea_pac: form.linea_pac ? Number(form.linea_pac) : undefined,
        producto_servicio: form.producto_servicio,
        imputacion_codigo: form.imputacion_codigo,
        linea_financiamiento_id: form.linea_financiamiento_id ? Number(form.linea_financiamiento_id) : undefined,
        monto_estimado: Number(form.monto_estimado || 0),
        cantidad: Number(form.cantidad || 1),
        cantidad_oc: Number(form.cantidad_oc || 1),
        tipo_compra: form.tipo_compra,
        comentario: form.comentario
      };
      const res = editingId
        ? await api.put(`/pac/${editingId}`, payload)
        : await api.post('/pac', payload);
      setMsg({ type: 'ok', text: res.data.message });
      setModalOpen(false);
      fetchPac();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error guardando línea PAC.' });
    }
  };

  const handleDelete = async (it: any) => {
    if (!window.confirm(`¿Eliminar la Línea PAC #${it.linea_pac} ("${it.producto_servicio}")?`)) return;
    setMsg(null);
    try {
      const res = await api.delete(`/pac/${it.id}`);
      setMsg({ type: 'ok', text: res.data.message });
      fetchPac();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error eliminando línea PAC.' });
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(null);
    const fd = new FormData();
    fd.append('archivo', file);
    fd.append('anio', String(anioActivo));
    try {
      const res = await api.post('/pac/importar-excel', fd);
      setMsg({ type: 'ok', text: res.data.message });
      fetchPac();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error importando planilla PAC.' });
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* Cabecera */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#016098] text-white">
              PLAN ANUAL DE COMPRAS (PAC {anioActivo})
            </span>
            <span className="text-xs text-slate-500 font-semibold">Referencia Mercado Público · Subtítulos 22 y 29</span>
          </div>
          <h1 className="text-xl font-extrabold text-slate-800 mt-1">
            Catálogo Plan Anual de Compras ({anioActivo}) y Avance de CDPs
          </h1>
          <p className="text-xs text-slate-500">
            Referencia planificada independiente de las líneas de financiamiento. Puede agregar, editar o importar líneas, y generar CDPs precargados.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              onClick={handleSyncToBudget}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Sincronizando...' : 'Sincronizar al Presupuesto'}
            </button>
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#39BABD] hover:bg-[#2da3a6] text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nueva Línea PAC
            </button>
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#016098] hover:bg-[#024a8d] text-white text-xs font-bold shadow-sm cursor-pointer">
              <Upload className="w-4 h-4" />
              Importar Excel PAC
              <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImport} />
            </label>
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

      {/* KPIs PAC */}
      {resumen && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-l-4 border-l-[#016098]">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-slate-500 font-bold uppercase">Total Planificado PAC {anioActivo}</p>
              <ShoppingBag className="w-4 h-4 text-[#016098]" />
            </div>
            <p className="text-2xl font-extrabold text-slate-800 mt-1">{formatCLP(resumen.totalMontoPac)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{resumen.totalItems} líneas de compra registradas</p>
          </div>

          <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-l-4 border-l-[#39BABD]">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-slate-500 font-bold uppercase">Subtítulo 22 vs. 29</p>
              <Layers className="w-4 h-4 text-[#39BABD]" />
            </div>
            <p className="text-sm font-extrabold text-slate-800 mt-1">Sub. 22: {formatCLP(resumen.totalSub22)}</p>
            <p className="text-xs font-bold text-[#016098] mt-0.5">Sub. 29: {formatCLP(resumen.totalSub29)}</p>
          </div>

          <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-l-4 border-l-emerald-500">
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-slate-500 font-bold uppercase">Monto Respaldado con CDP</p>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-extrabold text-emerald-700 mt-1">{formatCLP(resumen.totalEmitido)}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">En trámite (reservado): {formatCLP(resumen.totalReservado)}</p>
          </div>

          <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-l-4 border-l-amber-500">
            <p className="text-[11px] text-slate-500 font-bold uppercase">Cobertura Líneas PAC</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-1">
              {resumen.itemsConCdp} / {resumen.totalItems}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">Ítems PAC con al menos un CDP asociado</p>
          </div>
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
            placeholder="Buscar producto, servicio, asignación o N° línea..."
            className="pl-9 w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
          />
        </div>
        <select
          value={subtitulo}
          onChange={e => setSubtitulo(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
        >
          <option value="">Todos los Subtítulos</option>
          <option value="22">Subtítulo 22 (Bienes y Servicios)</option>
          <option value="29">Subtítulo 29 (Activos No Financieros)</option>
        </select>
        <select
          value={lineaFilter}
          onChange={e => setLineaFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
        >
          <option value="">Todas las Líneas de Financiamiento</option>
          {lineas.map(l => (
            <option key={l.id} value={l.id}>[{l.codigo}] {l.nombre}</option>
          ))}
        </select>
        <select
          value={estadoCdp}
          onChange={e => setEstadoCdp(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
        >
          <option value="">Todos (Con y Sin CDP)</option>
          <option value="CON_CDP">Con CDP emitido / en trámite</option>
          <option value="SIN_CDP">Sin CDP aún</option>
        </select>
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Cargando Plan Anual de Compras {anioActivo}...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            No se encontraron líneas PAC para el año {anioActivo} con los filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px] border-b border-slate-200">
                <tr>
                  <th className="px-3 py-3 text-center">Línea</th>
                  <th className="px-4 py-3">Producto o Servicio</th>
                  <th className="px-4 py-3">Asignación Presupuestaria</th>
                  <th className="px-4 py-3">Línea de Financiamiento</th>
                  <th className="px-4 py-3 text-right">Monto PAC</th>
                  <th className="px-4 py-3 text-right">Con CDP</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map(it => (
                  <tr key={it.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 text-center font-mono font-bold text-[#016098]">#{it.linea_pac}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800 max-w-md">
                      {it.producto_servicio}
                      {it.comentario && <p className="text-[10px] font-normal text-slate-400">{it.comentario}</p>}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-bold text-[#016098]">{it.imputacion_codigo}</span>
                      <p className="text-[11px] text-slate-500 max-w-[210px] truncate" title={it.imputacion_nombre}>
                        {it.imputacion_nombre}
                      </p>
                    </td>
                    <td className="px-4 py-2.5">
                      {canManage ? (
                        <select
                          value={it.linea_financiamiento_id || ''}
                          onChange={e => handleQuickChangeLinea(it, e.target.value)}
                          className="px-2 py-1 border border-slate-300 rounded text-[11px] bg-white font-semibold text-slate-700 max-w-[190px]"
                        >
                          {lineas.map(l => (
                            <option key={l.id} value={l.id}>[{l.codigo}] {l.nombre}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-semibold text-slate-700">{it.linea_codigo}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-slate-800 whitespace-nowrap">
                      {formatCLP(it.monto_estimado)}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {it.cdp_count > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                          {it.cdp_count} CDP · {formatCLP(it.monto_emitido_cdp + it.monto_reservado_cdp)}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">Sin CDP</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                      {canManage && (
                        <>
                          <button
                            onClick={() => openEdit(it)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-sky-50 hover:bg-sky-100 text-[#016098] font-bold cursor-pointer"
                            title="Editar línea PAC"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Editar
                          </button>
                          <button
                            onClick={() => handleDelete(it)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md bg-rose-50 hover:bg-rose-100 text-[#EB567F] font-bold cursor-pointer"
                            title="Eliminar línea PAC"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {user?.rol !== 'VISUALIZADOR' && (
                        <button
                          onClick={() => navigate(`/cdp/nuevo?pacId=${it.id}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#39BABD] hover:bg-[#2da3a6] text-white font-bold cursor-pointer"
                        >
                          <FilePlus2 className="w-3.5 h-3.5" /> CDP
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

      {/* Modal Crear / Editar Línea PAC */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-xl w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-extrabold text-[#016098]">
                {editingId ? `Editar Línea PAC #${form.linea_pac}` : `Nueva Línea Plan Anual de Compras (${anioActivo})`}
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveForm} className="space-y-3 text-xs">
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">N° Línea</label>
                  <input
                    type="number"
                    min={1}
                    placeholder="Auto"
                    value={form.linea_pac}
                    onChange={e => setForm({ ...form, linea_pac: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div className="col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">Producto o Servicio *</label>
                  <input
                    required
                    value={form.producto_servicio}
                    onChange={e => setForm({ ...form, producto_servicio: e.target.value })}
                    placeholder="Descripción de la compra planificada..."
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Asignación Presupuestaria *</label>
                  <SearchableSelect
                    required
                    value={form.imputacion_codigo}
                    onChange={val => setForm({ ...form, imputacion_codigo: val })}
                    placeholder="Buscar código o nombre de asignación..."
                    emptyText="No se encontraron asignaciones."
                    options={imputaciones.map(imp => ({
                      value: imp.codigo_completo,
                      badge: imp.codigo_completo,
                      label: `[${imp.codigo_completo}] ${imp.nombre}`,
                      searchText: `${imp.codigo_completo} ${imp.nombre}`
                    }))}
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Línea de Financiamiento *</label>
                  <SearchableSelect
                    required
                    value={String(form.linea_financiamiento_id || '')}
                    onChange={val => setForm({ ...form, linea_financiamiento_id: val })}
                    placeholder="Buscar línea de financiamiento..."
                    emptyText="No se encontraron líneas."
                    options={lineas.map(l => ({
                      value: String(l.id),
                      badge: l.codigo,
                      secondaryBadge: l.sector,
                      label: `[${l.codigo}] ${l.nombre}`,
                      searchText: `${l.codigo} ${l.nombre} ${l.sector || ''}`
                    }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Monto Estimado (CLP) *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={form.monto_estimado}
                    onChange={e => setForm({ ...form, monto_estimado: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Cantidad</label>
                  <input
                    type="number"
                    min={1}
                    value={form.cantidad}
                    onChange={e => setForm({ ...form, cantidad: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Cantidad OC</label>
                  <input
                    type="number"
                    min={1}
                    value={form.cantidad_oc}
                    onChange={e => setForm({ ...form, cantidad_oc: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Tipo de Compra</label>
                <select
                  value={form.tipo_compra}
                  onChange={e => setForm({ ...form, tipo_compra: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg bg-white"
                >
                  <option value="Procedimiento concursal">Procedimiento concursal</option>
                  <option value="Procedimientos especiales de contratación">Procedimientos especiales de contratación</option>
                  <option value="Convenio Marco">Convenio Marco</option>
                  <option value="Compra Ágil">Compra Ágil</option>
                  <option value="Trato Directo">Trato Directo</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Comentario (opcional)</label>
                <input
                  value={form.comentario}
                  onChange={e => setForm({ ...form, comentario: e.target.value })}
                  placeholder="Observaciones o unidad responsable..."
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border font-bold cursor-pointer">
                  Cancelar
                </button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#016098] text-white font-bold cursor-pointer">
                  {editingId ? 'Guardar Cambios' : 'Crear Línea PAC'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
