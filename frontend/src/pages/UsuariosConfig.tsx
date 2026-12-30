import React, { useEffect, useState } from 'react';
import {
  Save,
  UserPlus,
  Pencil,
  Trash2,
  X,
  KeyRound,
  Copy,
  ShieldCheck,
  Unlock,
  Activity
} from 'lucide-react';
import { api, rolLabel, getStoredUser, formatDate } from '../api';
import SearchableSelect from '../components/SearchableSelect';

const PERFILES_MATRIZ = [
  {
    rol: 'ADMIN_SISTEMA',
    nombre: 'Administrador de Sistema',
    color: 'bg-[#016098] text-white',
    permisos: 'Control total: usuarios, reseteo de claves, auditoría, parámetros CGR, mantenedores, presupuesto, PAC, visación, emisión directa y anulación.'
  },
  {
    rol: 'DAF',
    nombre: 'Dirección DAF (Aprobador / Emisor)',
    color: 'bg-emerald-700 text-white',
    permisos: 'Aprobación final y emisión oficial de correlativo CGR, emisión directa, anulación controlada, presupuesto, PAC, mantenedores y auditoría.'
  },
  {
    rol: 'PRESUPUESTO',
    nombre: 'Analista Presupuesto',
    color: 'bg-sky-700 text-white',
    permisos: 'Carga y modificación de presupuesto, gestión/sincronización PAC 2027, visación etapa 1 (Presupuesto) y mantenedores de líneas/clasificador.'
  },
  {
    rol: 'SOLICITANTE',
    nombre: 'Solo Solicitador (Funcionario)',
    color: 'bg-amber-600 text-white',
    permisos: 'Solo solicita CDPs, adjunta respaldos, consulta el avance de sus solicitudes (y de su departamento) y descarga sus PDFs oficiales emitidos.'
  },
  {
    rol: 'VISUALIZADOR',
    nombre: 'Auditor / Solo Lectura',
    color: 'bg-slate-600 text-white',
    permisos: 'Acceso exclusivo de lectura a Dashboard, Bandeja CDP, Presupuesto, Kardex, PAC y exportación Excel/PDF. Bloqueado de toda escritura.'
  }
];

export default function UsuariosConfig() {
  const user = getStoredUser();
  const isAdmin = user?.rol === 'ADMIN_SISTEMA';

  const [tab, setTab] = useState<'usuarios' | 'cgr' | 'auditoria'>('usuarios');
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
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [tempPwdModal, setTempPwdModal] = useState<{ username: string; password: string } | null>(null);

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
      api.get('/mantenedores/departamentos'),
      api.get('/auditoria?limit=100')
    ]).then(([cRes, uRes, dRes, aRes]) => {
      setConfig(cRes.data.data);
      setUsuarios(uRes.data.data || []);
      setDepartamentos(dRes.data.data || []);
      setAuditLogs(aRes.data.data || []);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.put('/mantenedores/configuracion', config);
      setMsg({ type: 'ok', text: res.data.message });
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error guardando parámetros.' });
    }
  };

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.post('/mantenedores/usuarios', uForm);
      setMsg({ type: 'ok', text: res.data.message });
      if (res.data.temporaryPassword) {
        setTempPwdModal({ username: uForm.username, password: res.data.temporaryPassword });
      }
      setUForm({ username: '', email: '', rut: '', nombre: '', cargo: '', rol: 'SOLICITANTE', departamento_id: '2', password: '' });
      load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error creando usuario.' });
    }
  };

  const handleResetPassword = async (u: any) => {
    if (!window.confirm(`¿Generar una nueva contraseña temporal para "${u.username}" (${u.nombre}) y exigir cambio al iniciar sesión?`)) return;
    setMsg(null);
    try {
      const res = await api.post(`/mantenedores/usuarios/${u.id}/reset-password`);
      setMsg({ type: 'ok', text: res.data.message });
      setTempPwdModal({ username: u.username, password: res.data.temporaryPassword });
      load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error reseteando contraseña.' });
    }
  };

  const handleUnlock = async (u: any) => {
    try {
      const res = await api.put(`/mantenedores/usuarios/${u.id}`, { desbloquear: true });
      setMsg({ type: 'ok', text: `Cuenta '${u.username}' desbloqueada. ${res.data.message}` });
      load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error desbloqueando cuenta.' });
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
      setMsg({ type: 'ok', text: res.data.message });
      setEditUser(null);
      load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error actualizando usuario.' });
    }
  };

  const deleteUser = async (u: any) => {
    if (!window.confirm(`¿Eliminar el usuario "${u.username}" (${u.nombre})?`)) return;
    try {
      const res = await api.delete(`/mantenedores/usuarios/${u.id}`);
      setMsg({ type: 'ok', text: res.data.message });
      load();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.response?.data?.message || 'Error eliminando usuario.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#016098] text-white">
            SEGURIDAD Y GOBERNANZA CMDS
          </span>
        </div>
        <h1 className="text-xl font-extrabold text-slate-800 mt-1">
          Usuarios, Perfiles de Acceso, Parámetros CGR y Auditoría
        </h1>
        <p className="text-xs text-slate-500">
          Administración de cuentas institucionales, reseteo seguro de contraseñas, matriz de perfiles RBAC y bitácora de seguridad.
        </p>

        <div className="flex flex-wrap gap-2 mt-4">
          <button
            onClick={() => setTab('usuarios')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'usuarios' ? 'bg-[#016098] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ShieldCheck className="w-4 h-4" /> Usuarios y Perfiles ({usuarios.length})
          </button>
          <button
            onClick={() => setTab('cgr')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'cgr' ? 'bg-[#016098] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Parámetros Oficiales CGR IN4/2026
          </button>
          <button
            onClick={() => { setTab('auditoria'); load(); }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
              tab === 'auditoria' ? 'bg-[#016098] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Activity className="w-4 h-4" /> Auditoría de Seguridad ({auditLogs.length})
          </button>
        </div>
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

      {/* TAB 1: USUARIOS Y PERFILES */}
      {tab === 'usuarios' && (
        <div className="space-y-5">
          {/* Matriz Visual de Perfiles */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
            <h2 className="text-sm font-extrabold text-[#016098] mb-3">Matriz de Perfiles de Acceso (RBAC)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
              {PERFILES_MATRIZ.map(p => (
                <div key={p.rol} className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between">
                  <div>
                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${p.color}`}>
                      {p.nombre}
                    </span>
                    <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">{p.permisos}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Alta y Tabla de Usuarios */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
            <h2 className="text-sm font-extrabold text-[#016098]">Mantenedor de Usuarios del Sistema</h2>

            {isAdmin && (
              <form onSubmit={createUser} className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <input required placeholder="Usuario (login)" value={uForm.username} onChange={e => setUForm({ ...uForm, username: e.target.value })} className="px-3 py-2 border rounded-lg bg-white" />
                <input required type="email" placeholder="Correo institucional" value={uForm.email} onChange={e => setUForm({ ...uForm, email: e.target.value })} className="px-3 py-2 border rounded-lg bg-white" />
                <input required placeholder="Nombre completo" value={uForm.nombre} onChange={e => setUForm({ ...uForm, nombre: e.target.value })} className="px-3 py-2 border rounded-lg bg-white" />
                <select value={uForm.rol} onChange={e => setUForm({ ...uForm, rol: e.target.value })} className="px-3 py-2 border rounded-lg bg-white font-semibold">
                  <option value="SOLICITANTE">Solo Solicitador (Funcionario)</option>
                  <option value="PRESUPUESTO">Analista Presupuesto</option>
                  <option value="DAF">Dirección DAF (Aprobador)</option>
                  <option value="VISUALIZADOR">Auditor / Solo Lectura</option>
                  <option value="ADMIN_SISTEMA">Administrador de Sistema</option>
                </select>
                <div className="md:col-span-2">
                  <SearchableSelect
                    allowClear={false}
                    value={String(uForm.departamento_id || '')}
                    onChange={val => setUForm({ ...uForm, departamento_id: val })}
                    placeholder="Buscar departamento / unidad..."
                    emptyText="Sin departamentos coincidentes."
                    options={departamentos.map(d => ({
                      value: String(d.id),
                      secondaryBadge: d.sector,
                      label: d.nombre,
                      searchText: `${d.nombre} ${d.sector || ''}`
                    }))}
                  />
                </div>
                <input placeholder="Clave inicial (vacío = generar clave segura)" value={uForm.password} onChange={e => setUForm({ ...uForm, password: e.target.value })} className="px-3 py-2 border rounded-lg bg-white" />
                <button type="submit" className="inline-flex items-center justify-center gap-1.5 bg-[#39BABD] hover:bg-[#2da3a6] text-white font-bold rounded-lg px-3 py-2 cursor-pointer">
                  <UserPlus className="w-4 h-4" /> Crear Usuario
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 uppercase text-[11px] text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Usuario</th>
                    <th className="px-4 py-2.5">Nombre / Correo</th>
                    <th className="px-4 py-2.5">Departamento</th>
                    <th className="px-4 py-2.5">Perfil</th>
                    <th className="px-4 py-2.5">Seguridad</th>
                    {isAdmin && <th className="px-4 py-2.5 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usuarios.map(u => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-bold text-[#016098]">{u.username}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-800">{u.nombre}</p>
                        <p className="text-[11px] text-slate-400">{u.email}</p>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{u.departamento_nombre}</td>
                      <td className="px-4 py-2.5">
                        <span className="px-2 py-0.5 rounded bg-sky-100 text-[#016098] font-bold text-[10px]">
                          {rolLabel(u.rol)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 space-x-1">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${u.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                          {u.activo ? 'ACTIVO' : 'INACTIVO'}
                        </span>
                        {u.bloqueado && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white">
                            BLOQUEADO
                          </span>
                        )}
                        {u.debe_cambiar_clave && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            CAMBIO CLAVE
                          </span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                          {u.bloqueado && (
                            <button
                              onClick={() => handleUnlock(u)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold cursor-pointer"
                              title="Desbloquear cuenta"
                            >
                              <Unlock className="w-3.5 h-3.5" /> Desbloquear
                            </button>
                          )}
                          <button
                            onClick={() => handleResetPassword(u)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold cursor-pointer"
                            title="Generar nueva clave temporal"
                          >
                            <KeyRound className="w-3.5 h-3.5" /> Reset Clave
                          </button>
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
                              <Trash2 className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* TAB 2: PARÁMETROS CGR */}
      {tab === 'cgr' && (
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
              <Save className="w-4 h-4" /> Guardar Parámetros CGR y Correo
            </button>
          </div>

          {/* Sección SMTP Microsoft 365 */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-[#016098]">Notificaciones por Correo Electrónico (SMTP Microsoft 365)</h3>
                <p className="text-xs text-slate-500">
                  Envía avisos automáticos a Presupuesto, DAF y la Unidad Requirente en cada cambio de etapa del flujo CDP.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!config.smtp_enabled}
                  onChange={e => setConfig({ ...config, smtp_enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#016098]"
                />
                Activar Envío de Correos
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Servidor SMTP</label>
                <input value={config.smtp_host || 'smtp.office365.com'} onChange={e => setConfig({ ...config, smtp_host: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Puerto</label>
                <input type="number" value={config.smtp_port || 587} onChange={e => setConfig({ ...config, smtp_port: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Cuenta Remitente (Usuario SMTP)</label>
                <input value={config.smtp_user || ''} onChange={e => setConfig({ ...config, smtp_user: e.target.value })} placeholder="notificaciones.daf@cmds.cl" className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Contraseña SMTP (dejar vacío para mantener)</label>
                <input type="password" value={config.smtp_pass === '********' ? '' : (config.smtp_pass || '')} onChange={e => setConfig({ ...config, smtp_pass: e.target.value })} placeholder="••••••••" className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Correo Destino Área Presupuesto</label>
                <input type="email" value={config.correo_presupuesto || ''} onChange={e => setConfig({ ...config, correo_presupuesto: e.target.value })} placeholder="presupuesto@cmds.cl" className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Correo Destino DAF</label>
                <input type="email" value={config.correo_daf || ''} onChange={e => setConfig({ ...config, correo_daf: e.target.value })} placeholder="daf@cmds.cl" className="w-full px-3 py-2 border rounded-lg" />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  setMsg(null);
                  try {
                    const res = await api.post('/mantenedores/configuracion/probar-correo', { destinatario: user?.email });
                    setMsg({ type: 'ok', text: res.data.message });
                  } catch (err: any) {
                    setMsg({ type: 'err', text: err.response?.data?.message || 'Error probando SMTP.' });
                  }
                }}
                className="px-4 py-2 rounded-lg border border-[#016098] text-[#016098] hover:bg-sky-50 text-xs font-bold cursor-pointer"
              >
                Enviar Correo de Prueba ({user?.email})
              </button>
              <button type="submit" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#016098] text-white text-xs font-bold cursor-pointer">
                <Save className="w-4 h-4" /> Guardar Configuración
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: AUDITORÍA DE SEGURIDAD */}
      {tab === 'auditoria' && (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="text-sm font-extrabold text-[#016098]">Bitácora de Eventos de Seguridad (Últimos 100)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 uppercase text-[10px] text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Fecha</th>
                  <th className="px-4 py-2.5">Nivel</th>
                  <th className="px-4 py-2.5">Evento</th>
                  <th className="px-4 py-2.5">Usuario</th>
                  <th className="px-4 py-2.5">IP</th>
                  <th className="px-4 py-2.5">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2 text-slate-500 whitespace-nowrap">{formatDate(log.fecha)} {new Date(log.fecha).toLocaleTimeString('es-CL')}</td>
                    <td className="px-4 py-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        log.nivel === 'ALERT' ? 'bg-rose-600 text-white' : log.nivel === 'WARN' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-[#016098]'
                      }`}>
                        {log.nivel}
                      </span>
                    </td>
                    <td className="px-4 py-2 font-mono font-bold text-slate-800">{log.accion}</td>
                    <td className="px-4 py-2 font-semibold text-[#016098]">{log.usuario}</td>
                    <td className="px-4 py-2 font-mono text-slate-500">{log.ip}</td>
                    <td className="px-4 py-2 text-slate-600">{log.detalle}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Contraseña Temporal Generada */}
      {tempPwdModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <h3 className="text-base font-extrabold text-[#016098]">Contraseña Temporal Generada</h3>
            <p className="text-xs text-slate-600">
              Entrega esta clave temporal al usuario <strong>{tempPwdModal.username}</strong>. Al iniciar sesión el sistema le exigirá cambiarla obligatoriamente.
            </p>
            <div className="p-3.5 rounded-xl bg-slate-900 text-emerald-300 font-mono text-base font-bold flex items-center justify-between">
              <span>{tempPwdModal.password}</span>
              <button
                onClick={() => navigator.clipboard.writeText(tempPwdModal.password)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white text-xs font-sans cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copiar
              </button>
            </div>
            <div className="flex justify-end">
              <button onClick={() => setTempPwdModal(null)} className="px-4 py-2 rounded-lg bg-[#016098] text-white text-xs font-bold cursor-pointer">
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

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
                    <option value="SOLICITANTE">Solo Solicitador</option>
                    <option value="PRESUPUESTO">Analista Presupuesto</option>
                    <option value="DAF">Dirección DAF</option>
                    <option value="VISUALIZADOR">Auditor / Solo Lectura</option>
                    <option value="ADMIN_SISTEMA">Admin Sistema</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Departamento</label>
                  <SearchableSelect
                    allowClear={false}
                    value={String(editUser.departamento_id || '')}
                    onChange={val => setEditUser({ ...editUser, departamento_id: val })}
                    placeholder="Buscar departamento / unidad..."
                    emptyText="Sin departamentos coincidentes."
                    options={departamentos.map(d => ({
                      value: String(d.id),
                      secondaryBadge: d.sector,
                      label: d.nombre,
                      searchText: `${d.nombre} ${d.sector || ''}`
                    }))}
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Asignar Contraseña Manual (opcional)</label>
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
