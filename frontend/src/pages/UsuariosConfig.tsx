import React, { useEffect, useState } from 'react';
import { Save, UserPlus, Pencil, Trash2, X } from 'lucide-react';
import { api, rolLabel, getStoredUser } from '../api';

export default function UsuariosConfig() {
  const user = getStoredUser();
  const isAdmin = user?.rol === 'ADMIN_SISTEMA';

  const [config, setConfig] = useState<any>({
    nombre_entidad: '',
    codigo_estado_id: '',
    direccion_pie: '',
    fono_pie: '',
    sitio_web: '',
    anio_activo: 2027
  });
  const [usuarios, setUsuarios] = useState<any[]>([]);
  const [departamentos, setDepartamentos] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const [uForm, setUForm] = useState({
    username: '',
    email: '',
    rut: '',
    nombre: '',
    cargo: '',
    rol: 'SOLICITANTE',
    departamento_id: '2',
    password: ''
  });
  const [editUser, setEditUser] = useState<any>(null);

  const load = () => {
    Promise.all([
      api.get('/mantenedores/configuracion'),
      api.get('/mantenedores/usuarios'),
      api.get('/mantenedores/departamentos')
    ]).then(([cRes, uRes, dRes]) => {
      setConfig(cRes.data.data);
      setUsuarios(uRes.data.data || []);
      setDepartamentos(dRes.data.data || []);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.put('/mantenedores/configuracion', config);
      setMsg(res.data.message);
    } catch (err: any) {
      setMsg(err.response?.data?.message || 'Error guardando parámetros.');
    }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/mantenedores/usuarios', uForm);
      setMsg(res.data.message);
      setUForm({ username: '', email: '', rut: '', nombre: '', cargo: '', rol: 'SOLICITANTE', departamento_id: '2', password: '' });
      load();
    } catch (err: any) {
      setMsg(err.response?.data?.message || 'Error creando usuario.');
    }
  };

  const saveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.put(`/mantenedores/usuarios/${editUser.id}`, {
        nombre: editUser.nombre,
        cargo: editUser.cargo,
        rol: editUser.rol,
        departamento_id: editUser.departamento_id,
        activo: editUser.activo,
        desbloquear: editUser.desbloquear,
        resetPassword: editUser.resetPassword || undefined
      });
      setMsg(res.data.message);
      setEditUser(null);
      load();
    } catch (err: any) {
      setMsg(err.response?.data?.message || 'Error actualizando usuario.');
    }
  };

  const deleteUser = async (u: any) => {
    if (!window.confirm(`¿Eliminar el usuario "${u.username}" (${u.nombre})?`)) return;
    try {
      const res = await api.delete(`/mantenedores/usuarios/${u.id}`);
      setMsg(res.data.message);
      load();
    } catch (err: any) {
      setMsg(err.response?.data?.message || 'Error eliminando usuario.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <h1 className="text-xl font-extrabold text-slate-800">Parámetros Institucionales CGR y Usuarios</h1>
        <p className="text-xs text-slate-500">
          Configuración del encabezado oficial exigido por el Instructivo CGR N° IN4/2026 y control de accesos por rol.
        </p>
      </div>

      {msg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex justify-between">
          <span>{msg}</span>
          <button onClick={() => setMsg('')} className="underline cursor-pointer">Cerrar</button>
        </div>
      )}

      {/* Parámetros CGR */}
      <form onSubmit={saveConfig} className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-extrabold text-[#016098]">Encabezado Oficial CGR IN4/2026</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Nombre de la Entidad (Servicio)</label>
            <input
              value={config.nombre_entidad}
              onChange={e => setConfig({ ...config, nombre_entidad: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Identificador Codificador del Estado (ID) — codificador.digital.gob.cl
            </label>
            <input
              value={config.codigo_estado_id}
              onChange={e => setConfig({ ...config, codigo_estado_id: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold text-[#016098]"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">Dirección Pie de Página</label>
            <input
              value={config.direccion_pie}
              onChange={e => setConfig({ ...config, direccion_pie: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Teléfono</label>
              <input
                value={config.fono_pie}
                onChange={e => setConfig({ ...config, fono_pie: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Sitio Web</label>
              <input
                value={config.sitio_web}
                onChange={e => setConfig({ ...config, sitio_web: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#016098] text-white text-xs font-bold cursor-pointer">
            <Save className="w-4 h-4" /> Guardar Parámetros CGR
          </button>
        </div>
      </form>

      {/* Usuarios */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-extrabold text-[#016098]">Usuarios y Perfiles del Sistema</h2>

        {isAdmin && (
          <form onSubmit={createUser} className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <input required placeholder="Usuario (login)" value={uForm.username} onChange={e => setUForm({ ...uForm, username: e.target.value })} className="px-3 py-2 border rounded-lg bg-white" />
            <input required type="email" placeholder="Correo institucional" value={uForm.email} onChange={e => setUForm({ ...uForm, email: e.target.value })} className="px-3 py-2 border rounded-lg bg-white" />
            <input required placeholder="Nombre completo" value={uForm.nombre} onChange={e => setUForm({ ...uForm, nombre: e.target.value })} className="px-3 py-2 border rounded-lg bg-white" />
            <select value={uForm.rol} onChange={e => setUForm({ ...uForm, rol: e.target.value })} className="px-3 py-2 border rounded-lg bg-white">
              <option value="SOLICITANTE">Solicitante (Emite Solicitudes)</option>
              <option value="PRESUPUESTO">Presupuesto (Revisa y Carga)</option>
              <option value="DAF">DAF (Aprueba y Emite Oficial)</option>
              <option value="VISUALIZADOR">Auditor / Solo Lectura</option>
              <option value="ADMIN_SISTEMA">Administrador de Sistema</option>
            </select>
            <select value={uForm.departamento_id} onChange={e => setUForm({ ...uForm, departamento_id: e.target.value })} className="md:col-span-2 px-3 py-2 border rounded-lg bg-white">
              {departamentos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
            <input placeholder="Clave inicial (defecto: CmdsCdp#2027!)" value={uForm.password} onChange={e => setUForm({ ...uForm, password: e.target.value })} className="px-3 py-2 border rounded-lg bg-white" />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 bg-[#39BABD] text-white font-bold rounded-lg px-3 py-2 cursor-pointer">
              <UserPlus className="w-4 h-4" /> Crear Usuario
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 uppercase text-[11px] text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Usuario</th>
                <th className="px-4 py-2.5">Nombre</th>
                <th className="px-4 py-2.5">Correo</th>
                <th className="px-4 py-2.5">Departamento</th>
                <th className="px-4 py-2.5">Perfil</th>
                <th className="px-4 py-2.5">Estado</th>
                {isAdmin && <th className="px-4 py-2.5 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {usuarios.map(u => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-bold text-[#016098]">{u.username}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">{u.nombre}</td>
                  <td className="px-4 py-2.5 text-slate-500">{u.email}</td>
                  <td className="px-4 py-2.5 text-slate-600">{u.departamento_nombre}</td>
                  <td className="px-4 py-2.5">
                    <span className="px-2 py-0.5 rounded bg-sky-100 text-[#016098] font-bold text-[10px]">
                      {rolLabel(u.rol)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${u.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                      {u.activo ? 'ACTIVO' : 'INACTIVO'}
                    </span>
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                      <button
                        onClick={() => setEditUser({ ...u, resetPassword: '', desbloquear: false })}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-50 hover:bg-sky-100 text-[#016098] font-bold cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Editar
                      </button>
                      {u.id !== user?.id && (
                        <button
                          onClick={() => deleteUser(u)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-[#EB567F] font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Eliminar
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Editar Usuario */}
      {editUser && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-extrabold text-[#016098]">Editar Usuario ({editUser.username})</h3>
              <button onClick={() => setEditUser(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={saveEditUser} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nombre Completo *</label>
                <input required value={editUser.nombre} onChange={e => setEditUser({ ...editUser, nombre: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Perfil / Rol *</label>
                  <select value={editUser.rol} onChange={e => setEditUser({ ...editUser, rol: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    <option value="SOLICITANTE">Solicitante</option>
                    <option value="PRESUPUESTO">Presupuesto</option>
                    <option value="DAF">DAF</option>
                    <option value="VISUALIZADOR">Auditor / Lectura</option>
                    <option value="ADMIN_SISTEMA">Admin Sistema</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Departamento</label>
                  <select value={editUser.departamento_id || ''} onChange={e => setEditUser({ ...editUser, departamento_id: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    {departamentos.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Resetear Contraseña (opcional)</label>
                <input
                  type="text"
                  value={editUser.resetPassword}
                  onChange={e => setEditUser({ ...editUser, resetPassword: e.target.value })}
                  placeholder="Dejar vacío para mantener clave actual"
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </div>
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={!!editUser.activo} onChange={e => setEditUser({ ...editUser, activo: e.target.checked })} className="accent-[#016098]" />
                  Usuario Activo
                </label>
                {editUser.bloqueado && (
                  <label className="flex items-center gap-2 font-bold text-amber-700 cursor-pointer">
                    <input type="checkbox" checked={!!editUser.desbloquear} onChange={e => setEditUser({ ...editUser, desbloquear: e.target.checked })} className="accent-[#016098]" />
                    Desbloquear Cuenta
                  </label>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditUser(null)} className="px-4 py-2 rounded-lg border font-bold cursor-pointer">Cancelar</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#016098] text-white font-bold cursor-pointer">Guardar Cambios</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
