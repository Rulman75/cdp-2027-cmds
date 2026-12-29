import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, X } from 'lucide-react';
import { api } from '../api';

export default function Mantenedores() {
  const [tab, setTab] = useState<'lineas' | 'imputaciones' | 'departamentos' | 'firmantes'>('lineas');
  const [data, setData] = useState<any>({ lineas: [], imputaciones: [], departamentos: [], firmantes: [] });
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Formularios de creación
  const [lineaForm, setLineaForm] = useState({ codigo: '', nombre: '', sector: 'SALUD', descripcion: '' });
  const [impForm, setImpForm] = useState({ subtitulo: '22', item: '', asignacion: '', subasignacion: '', nombre: '' });
  const [depForm, setDepForm] = useState({ codigo: '', nombre: '', sector: 'ADMINISTRACION', jefe_nombre: '', correo: '' });
  const [firmForm, setFirmForm] = useState({ rut: '', nombre_completo: '', cargo: '', calidad_juridica: 'PLANTA', decreto_delegacion: '', es_titular: false });

  // Estados de edición (modal por pestaña)
  const [editLinea, setEditLinea] = useState<any>(null);
  const [editImp, setEditImp] = useState<any>(null);
  const [editDep, setEditDep] = useState<any>(null);
  const [editFirm, setEditFirm] = useState<any>(null);

  const load = () => {
    api.get('/mantenedores/catalogos').then(res => setData(res.data));
  };

  useEffect(() => {
    load();
  }, []);

  const showOk = (text: string) => setMsg({ type: 'ok', text });
  const showErr = (err: any) => setMsg({ type: 'err', text: err.response?.data?.message || 'Ocurrió un error.' });

  // === LÍNEAS ===
  const submitLinea = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/mantenedores/lineas', lineaForm);
      showOk(res.data.message);
      setLineaForm({ codigo: '', nombre: '', sector: 'SALUD', descripcion: '' });
      load();
    } catch (err) {
      showErr(err);
    }
  };

  const saveEditLinea = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.put(`/mantenedores/lineas/${editLinea.id}`, editLinea);
      showOk(res.data.message);
      setEditLinea(null);
      load();
    } catch (err) {
      showErr(err);
    }
  };

  const deleteLinea = async (l: any) => {
    if (!window.confirm(`¿Eliminar la línea de financiamiento "${l.nombre}" (${l.codigo})?`)) return;
    try {
      const res = await api.delete(`/mantenedores/lineas/${l.id}`);
      showOk(res.data.message);
      load();
    } catch (err) {
      showErr(err);
    }
  };

  // === IMPUTACIONES ===
  const submitImp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/mantenedores/imputaciones', impForm);
      showOk(res.data.message);
      setImpForm({ subtitulo: '22', item: '', asignacion: '', subasignacion: '', nombre: '' });
      load();
    } catch (err) {
      showErr(err);
    }
  };

  const saveEditImp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.put(`/mantenedores/imputaciones/${editImp.id}`, editImp);
      showOk(res.data.message);
      setEditImp(null);
      load();
    } catch (err) {
      showErr(err);
    }
  };

  const deleteImp = async (i: any) => {
    if (!window.confirm(`¿Eliminar la imputación "${i.codigo_completo} — ${i.nombre}"?`)) return;
    try {
      const res = await api.delete(`/mantenedores/imputaciones/${i.id}`);
      showOk(res.data.message);
      load();
    } catch (err) {
      showErr(err);
    }
  };

  // === DEPARTAMENTOS ===
  const submitDep = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/mantenedores/departamentos', depForm);
      showOk(res.data.message);
      setDepForm({ codigo: '', nombre: '', sector: 'ADMINISTRACION', jefe_nombre: '', correo: '' });
      load();
    } catch (err) {
      showErr(err);
    }
  };

  const saveEditDep = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.put(`/mantenedores/departamentos/${editDep.id}`, editDep);
      showOk(res.data.message);
      setEditDep(null);
      load();
    } catch (err) {
      showErr(err);
    }
  };

  const deleteDep = async (d: any) => {
    if (!window.confirm(`¿Eliminar el departamento "${d.nombre}"?`)) return;
    try {
      const res = await api.delete(`/mantenedores/departamentos/${d.id}`);
      showOk(res.data.message);
      load();
    } catch (err) {
      showErr(err);
    }
  };

  // === FIRMANTES ===
  const submitFirm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/mantenedores/firmantes', firmForm);
      showOk(res.data.message);
      setFirmForm({ rut: '', nombre_completo: '', cargo: '', calidad_juridica: 'PLANTA', decreto_delegacion: '', es_titular: false });
      load();
    } catch (err) {
      showErr(err);
    }
  };

  const saveEditFirm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.put(`/mantenedores/firmantes/${editFirm.id}`, editFirm);
      showOk(res.data.message);
      setEditFirm(null);
      load();
    } catch (err) {
      showErr(err);
    }
  };

  const deleteFirm = async (f: any) => {
    if (!window.confirm(`¿Eliminar al firmante "${f.nombre_completo}"?`)) return;
    try {
      const res = await api.delete(`/mantenedores/firmantes/${f.id}`);
      showOk(res.data.message);
      load();
    } catch (err) {
      showErr(err);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <h1 className="text-xl font-extrabold text-slate-800">Mantenedores Maestros del Sistema CDP</h1>
        <p className="text-xs text-slate-500">
          Creación, edición y eliminación de líneas de financiamiento, clasificador presupuestario (Subtítulos 22, 24, 29, 31 y 33), departamentos y firmantes autorizados.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          {[
            ['lineas', 'Líneas de Financiamiento'],
            ['imputaciones', 'Clasificador Presupuestario'],
            ['departamentos', 'Departamentos'],
            ['firmantes', 'Firmantes Autorizados (CGR)']
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => { setTab(k as any); setMsg(null); }}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                tab === k ? 'bg-[#016098] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex justify-between ${
            msg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <span>{msg.text}</span>
          <button onClick={() => setMsg(null)} className="underline cursor-pointer">Cerrar</button>
        </div>
      )}

      {/* TAB LÍNEAS */}
      {tab === 'lineas' && (
        <div className="space-y-4">
          <form onSubmit={submitLinea} className="bg-white rounded-xl p-4 border border-slate-200 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
            <input required placeholder="Código (Ej: SEP-27)" value={lineaForm.codigo} onChange={e => setLineaForm({ ...lineaForm, codigo: e.target.value })} className="px-3 py-2 border rounded-lg" />
            <input required placeholder="Nombre Línea de Financiamiento" value={lineaForm.nombre} onChange={e => setLineaForm({ ...lineaForm, nombre: e.target.value })} className="md:col-span-2 px-3 py-2 border rounded-lg" />
            <select value={lineaForm.sector} onChange={e => setLineaForm({ ...lineaForm, sector: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
              <option value="SALUD">SALUD</option>
              <option value="ADMINISTRACION">ADMINISTRACION</option>
              <option value="TRANSVERSAL">TRANSVERSAL</option>
            </select>
            <input placeholder="Descripción (opcional)" value={lineaForm.descripcion} onChange={e => setLineaForm({ ...lineaForm, descripcion: e.target.value })} className="px-3 py-2 border rounded-lg" />
            <button type="submit" className="inline-flex items-center justify-center gap-1 bg-[#39BABD] hover:bg-[#2da3a6] text-white font-bold rounded-lg px-3 py-2 cursor-pointer">
              <Plus className="w-4 h-4" /> Agregar
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase text-[11px] text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Código</th>
                  <th className="px-4 py-2.5">Nombre</th>
                  <th className="px-4 py-2.5">Sector</th>
                  <th className="px-4 py-2.5">Descripción</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.lineas || []).map((l: any) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-bold text-[#016098]">{l.codigo}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{l.nombre}</td>
                    <td className="px-4 py-2.5"><span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold">{l.sector}</span></td>
                    <td className="px-4 py-2.5 text-slate-500 max-w-xs truncate">{l.descripcion}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${l.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                        {l.activo ? 'ACTIVA' : 'INACTIVA'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                      <button onClick={() => setEditLinea({ ...l })} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-50 hover:bg-sky-100 text-[#016098] font-bold cursor-pointer">
                        <Pencil className="w-3.5 h-3.5" /> Editar
                      </button>
                      <button onClick={() => deleteLinea(l)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-[#EB567F] font-bold cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" /> Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB IMPUTACIONES */}
      {tab === 'imputaciones' && (
        <div className="space-y-4">
          <form onSubmit={submitImp} className="bg-white rounded-xl p-4 border border-slate-200 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
            <select value={impForm.subtitulo} onChange={e => setImpForm({ ...impForm, subtitulo: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
              <option value="22">Subtítulo 22</option>
              <option value="24">Subtítulo 24</option>
              <option value="29">Subtítulo 29</option>
              <option value="31">Subtítulo 31</option>
              <option value="33">Subtítulo 33</option>
            </select>
            <input required placeholder="Ítem (ej: 04)" value={impForm.item} onChange={e => setImpForm({ ...impForm, item: e.target.value })} className="px-3 py-2 border rounded-lg" />
            <input placeholder="Asig. (opcional, ej: 001)" value={impForm.asignacion} onChange={e => setImpForm({ ...impForm, asignacion: e.target.value })} className="px-3 py-2 border rounded-lg" />
            <input required placeholder="Nombre Imputación" value={impForm.nombre} onChange={e => setImpForm({ ...impForm, nombre: e.target.value })} className="md:col-span-2 px-3 py-2 border rounded-lg" />
            <button type="submit" className="inline-flex items-center justify-center gap-1 bg-[#39BABD] hover:bg-[#2da3a6] text-white font-bold rounded-lg px-3 py-2 cursor-pointer">
              <Plus className="w-4 h-4" /> Agregar
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase text-[11px] text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Código</th>
                  <th className="px-4 py-2.5">Sub.</th>
                  <th className="px-4 py-2.5">Ítem</th>
                  <th className="px-4 py-2.5">Asig.</th>
                  <th className="px-4 py-2.5">Denominación</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.imputaciones || []).map((i: any) => (
                  <tr key={i.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-bold text-[#016098]">{i.codigo_completo}</td>
                    <td className="px-4 py-2.5">{i.subtitulo}</td>
                    <td className="px-4 py-2.5">{i.item}</td>
                    <td className="px-4 py-2.5">{i.asignacion || '—'}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-800">{i.nombre}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${i.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                        {i.activo ? 'VIGENTE' : 'INACTIVA'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                      <button onClick={() => setEditImp({ ...i })} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-50 hover:bg-sky-100 text-[#016098] font-bold cursor-pointer">
                        <Pencil className="w-3.5 h-3.5" /> Editar
                      </button>
                      <button onClick={() => deleteImp(i)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-[#EB567F] font-bold cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" /> Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB DEPARTAMENTOS */}
      {tab === 'departamentos' && (
        <div className="space-y-4">
          <form onSubmit={submitDep} className="bg-white rounded-xl p-4 border border-slate-200 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
            <input required placeholder="Código" value={depForm.codigo} onChange={e => setDepForm({ ...depForm, codigo: e.target.value })} className="px-3 py-2 border rounded-lg" />
            <input required placeholder="Nombre Departamento / Unidad" value={depForm.nombre} onChange={e => setDepForm({ ...depForm, nombre: e.target.value })} className="md:col-span-2 px-3 py-2 border rounded-lg" />
            <select value={depForm.sector} onChange={e => setDepForm({ ...depForm, sector: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
              <option value="ADMINISTRACION">ADMINISTRACION</option>
              <option value="SALUD">SALUD</option>
              <option value="TRANSVERSAL">TRANSVERSAL</option>
            </select>
            <input placeholder="Correo" value={depForm.correo} onChange={e => setDepForm({ ...depForm, correo: e.target.value })} className="px-3 py-2 border rounded-lg" />
            <button type="submit" className="inline-flex items-center justify-center gap-1 bg-[#39BABD] hover:bg-[#2da3a6] text-white font-bold rounded-lg px-3 py-2 cursor-pointer">
              <Plus className="w-4 h-4" /> Agregar
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase text-[11px] text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Código</th>
                  <th className="px-4 py-2.5">Departamento</th>
                  <th className="px-4 py-2.5">Sector</th>
                  <th className="px-4 py-2.5">Correo</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.departamentos || []).map((d: any) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-bold text-[#016098]">{d.codigo}</td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">{d.nombre}</td>
                    <td className="px-4 py-2.5">{d.sector}</td>
                    <td className="px-4 py-2.5 text-slate-500">{d.correo}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${d.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                        {d.activo ? 'ACTIVO' : 'INACTIVO'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                      <button onClick={() => setEditDep({ ...d })} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-50 hover:bg-sky-100 text-[#016098] font-bold cursor-pointer">
                        <Pencil className="w-3.5 h-3.5" /> Editar
                      </button>
                      <button onClick={() => deleteDep(d)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-[#EB567F] font-bold cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" /> Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB FIRMANTES */}
      {tab === 'firmantes' && (
        <div className="space-y-4">
          <form onSubmit={submitFirm} className="bg-white rounded-xl p-4 border border-slate-200 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs">
            <input required placeholder="Nombre Completo" value={firmForm.nombre_completo} onChange={e => setFirmForm({ ...firmForm, nombre_completo: e.target.value })} className="md:col-span-2 px-3 py-2 border rounded-lg" />
            <input required placeholder="Cargo" value={firmForm.cargo} onChange={e => setFirmForm({ ...firmForm, cargo: e.target.value })} className="px-3 py-2 border rounded-lg" />
            <select value={firmForm.calidad_juridica} onChange={e => setFirmForm({ ...firmForm, calidad_juridica: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
              <option value="PLANTA">PLANTA</option>
              <option value="CONTRATA">CONTRATA</option>
              <option value="HONORARIOS_AGENTE_PUBLICO">HONORARIOS (Agente Público)</option>
            </select>
            <input placeholder="Resolución / Decreto" value={firmForm.decreto_delegacion} onChange={e => setFirmForm({ ...firmForm, decreto_delegacion: e.target.value })} className="px-3 py-2 border rounded-lg" />
            <button type="submit" className="inline-flex items-center justify-center gap-1 bg-[#39BABD] hover:bg-[#2da3a6] text-white font-bold rounded-lg px-3 py-2 cursor-pointer">
              <Plus className="w-4 h-4" /> Registrar
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase text-[11px] text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Nombre Completo</th>
                  <th className="px-4 py-2.5">Cargo</th>
                  <th className="px-4 py-2.5">Calidad Jurídica (CGR)</th>
                  <th className="px-4 py-2.5">Resolución</th>
                  <th className="px-4 py-2.5">Titular / Estado</th>
                  <th className="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(data.firmantes || []).map((f: any) => (
                  <tr key={f.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-bold text-slate-800">{f.nombre_completo}</td>
                    <td className="px-4 py-2.5 text-slate-600">{f.cargo}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#016098]">{f.calidad_juridica}</td>
                    <td className="px-4 py-2.5 text-slate-500">{f.decreto_delegacion}</td>
                    <td className="px-4 py-2.5 space-x-1">
                      {f.es_titular ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">TITULAR</span>
                      ) : (
                        <span className="text-slate-500">Subrogante</span>
                      )}
                      {!f.activo && <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-600 font-bold text-[10px]">INACTIVO</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                      <button onClick={() => setEditFirm({ ...f })} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-50 hover:bg-sky-100 text-[#016098] font-bold cursor-pointer">
                        <Pencil className="w-3.5 h-3.5" /> Editar
                      </button>
                      <button onClick={() => deleteFirm(f)} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-[#EB567F] font-bold cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" /> Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL EDITAR LÍNEA */}
      {editLinea && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-extrabold text-[#016098]">Editar Línea de Financiamiento</h3>
              <button onClick={() => setEditLinea(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={saveEditLinea} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Código *</label>
                  <input required value={editLinea.codigo} onChange={e => setEditLinea({ ...editLinea, codigo: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sector *</label>
                  <select value={editLinea.sector} onChange={e => setEditLinea({ ...editLinea, sector: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    <option value="SALUD">SALUD</option>
                    <option value="ADMINISTRACION">ADMINISTRACION</option>
                    <option value="TRANSVERSAL">TRANSVERSAL</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre *</label>
                <input required value={editLinea.nombre} onChange={e => setEditLinea({ ...editLinea, nombre: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Descripción</label>
                <input value={editLinea.descripcion || ''} onChange={e => setEditLinea({ ...editLinea, descripcion: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={!!editLinea.activo} onChange={e => setEditLinea({ ...editLinea, activo: e.target.checked })} className="accent-[#016098]" />
                Línea Activa / Vigente
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditLinea(null)} className="px-4 py-2 rounded-lg border font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#016098] text-white font-bold cursor-pointer">Guardar Cambios</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDITAR IMPUTACIÓN */}
      {editImp && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-extrabold text-[#016098]">Editar Imputación Presupuestaria</h3>
              <button onClick={() => setEditImp(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={saveEditImp} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Subtítulo *</label>
                  <select value={editImp.subtitulo} onChange={e => setEditImp({ ...editImp, subtitulo: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    <option value="22">22</option>
                    <option value="24">24</option>
                    <option value="29">29</option>
                    <option value="31">31</option>
                    <option value="33">33</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ítem *</label>
                  <input required value={editImp.item} onChange={e => setEditImp({ ...editImp, item: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Asignación</label>
                  <input value={editImp.asignacion || ''} onChange={e => setEditImp({ ...editImp, asignacion: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Denominación *</label>
                <input required value={editImp.nombre} onChange={e => setEditImp({ ...editImp, nombre: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={!!editImp.activo} onChange={e => setEditImp({ ...editImp, activo: e.target.checked })} className="accent-[#016098]" />
                Imputación Vigente
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditImp(null)} className="px-4 py-2 rounded-lg border font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#016098] text-white font-bold cursor-pointer">Guardar Cambios</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDITAR DEPARTAMENTO */}
      {editDep && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-extrabold text-[#016098]">Editar Departamento</h3>
              <button onClick={() => setEditDep(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={saveEditDep} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Código *</label>
                  <input required value={editDep.codigo} onChange={e => setEditDep({ ...editDep, codigo: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sector *</label>
                  <select value={editDep.sector} onChange={e => setEditDep({ ...editDep, sector: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    <option value="ADMINISTRACION">ADMINISTRACION</option>
                    <option value="SALUD">SALUD</option>
                    <option value="TRANSVERSAL">TRANSVERSAL</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre *</label>
                <input required value={editDep.nombre} onChange={e => setEditDep({ ...editDep, nombre: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jefatura</label>
                  <input value={editDep.jefe_nombre || ''} onChange={e => setEditDep({ ...editDep, jefe_nombre: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Correo</label>
                  <input value={editDep.correo || ''} onChange={e => setEditDep({ ...editDep, correo: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
              </div>
              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={!!editDep.activo} onChange={e => setEditDep({ ...editDep, activo: e.target.checked })} className="accent-[#016098]" />
                Departamento Activo
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditDep(null)} className="px-4 py-2 rounded-lg border font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#016098] text-white font-bold cursor-pointer">Guardar Cambios</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDITAR FIRMANTE */}
      {editFirm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-extrabold text-[#016098]">Editar Firmante Autorizado</h3>
              <button onClick={() => setEditFirm(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={saveEditFirm} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre Completo *</label>
                <input required value={editFirm.nombre_completo} onChange={e => setEditFirm({ ...editFirm, nombre_completo: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Cargo *</label>
                  <input required value={editFirm.cargo} onChange={e => setEditFirm({ ...editFirm, cargo: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Calidad Jurídica (CGR)</label>
                  <select value={editFirm.calidad_juridica} onChange={e => setEditFirm({ ...editFirm, calidad_juridica: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    <option value="PLANTA">PLANTA</option>
                    <option value="CONTRATA">CONTRATA</option>
                    <option value="HONORARIOS_AGENTE_PUBLICO">HONORARIOS (Agente Público)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Resolución / Decreto de Delegación</label>
                <input value={editFirm.decreto_delegacion || ''} onChange={e => setEditFirm({ ...editFirm, decreto_delegacion: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={!!editFirm.es_titular} onChange={e => setEditFirm({ ...editFirm, es_titular: e.target.checked })} className="accent-[#016098]" />
                  Firmante Titular
                </label>
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={!!editFirm.activo} onChange={e => setEditFirm({ ...editFirm, activo: e.target.checked })} className="accent-[#016098]" />
                  Activo
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditFirm(null)} className="px-4 py-2 rounded-lg border font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#016098] text-white font-bold cursor-pointer">Guardar Cambios</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
