import React, { useState, useEffect, useCallback } from 'react';
import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  FilePlus2,
  FileCheck2,
  Wallet,
  Settings2,
  ShieldCheck,
  QrCode,
  LogOut,
  ChevronDown,
  Menu,
  X,
  KeyRound,
  Bell
} from 'lucide-react';
import { APP_VERSION, api, getStoredUser, rolLabel, formatDate } from '../api';

interface LayoutProps {
  anioActivo: number;
  onChangeAnio: (anio: number) => void;
}

export default function Layout({ anioActivo, onChangeAnio }: LayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getStoredUser();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuCdpOpen, setMenuCdpOpen] = useState(true);
  const [menuPptoOpen, setMenuPptoOpen] = useState(true);
  const [menuMantOpen, setMenuMantOpen] = useState(true);

  const [showPassModal, setShowPassModal] = useState(false);
  const [cpCurrent, setCpCurrent] = useState('');
  const [cpNew, setCpNew] = useState('');
  const [cpConfirm, setCpConfirm] = useState('');
  const [cpMsg, setCpMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Notificaciones internas
  const [notifs, setNotifs] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifPanel, setShowNotifPanel] = useState(false);

  const loadNotifs = useCallback(() => {
    api
      .get('/notificaciones')
      .then(res => {
        setNotifs(res.data.data || []);
        setUnreadCount(res.data.noLeidas || 0);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadNotifs();
    const t = setInterval(loadNotifs, 30000);
    return () => clearInterval(t);
  }, [loadNotifs, location.pathname]);

  const handleMarkAllRead = async () => {
    await api.put('/notificaciones/leer-todas').catch(() => {});
    loadNotifs();
  };

  const isActive = (path: string) => location.pathname === path;

  const handleLogout = () => {
    localStorage.removeItem('cdp_token');
    localStorage.removeItem('cdp_user');
    navigate('/login');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setCpMsg(null);
    if (cpNew !== cpConfirm) {
      setCpMsg({ type: 'err', text: 'Las contraseñas nuevas no coinciden.' });
      return;
    }
    try {
      const res = await api.post('/auth/change-password', {
        currentPassword: cpCurrent,
        newPassword: cpNew
      });
      setCpMsg({ type: 'ok', text: res.data.message || 'Contraseña actualizada.' });
      setCpCurrent('');
      setCpNew('');
      setCpConfirm('');
    } catch (err: any) {
      setCpMsg({ type: 'err', text: err.response?.data?.message || 'Error al cambiar contraseña.' });
    }
  };

  const canManage = user && ['ADMIN_SISTEMA', 'DAF', 'PRESUPUESTO'].includes(user.rol);
  const canAdmin = user && ['ADMIN_SISTEMA', 'DAF'].includes(user.rol);
  const canSeeBudget = user && ['ADMIN_SISTEMA', 'DAF', 'PRESUPUESTO', 'VISUALIZADOR'].includes(user.rol);

  return (
    <div className="flex flex-col md:flex-row h-screen bg-[#f4f7f6] font-sans text-[#1e293b] print:bg-white print:h-auto">
      {/* Botón menú móvil */}
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="md:hidden fixed top-3 right-3 z-50 p-2 rounded-lg bg-[#016098] text-white shadow-lg print:hidden"
        aria-label="Abrir menú"
      >
        {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar Corporativo CMDS */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-[272px] bg-[#016098] text-white shrink-0 shadow-xl flex flex-col justify-between transition-transform duration-200 print:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-4 overflow-y-auto flex-1 custom-scrollbar">
          {/* Logo y cabecera institucional */}
          <div className="flex flex-col items-center pb-4 mb-4 border-b border-white/20 text-center">
            <img
              src="/logo.png"
              alt="Logo CMDS"
              className="max-w-[88px] h-auto mb-2.5 bg-white p-2 rounded-lg shadow-md"
              onError={e => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
            <h4 className="text-[1.05rem] font-extrabold tracking-wide leading-tight">
              CMDS · Sistema CDP
            </h4>
            <p className="text-[0.72rem] text-blue-200 mt-0.5">
              Disponibilidad Presupuestaria · CGR IN4/2026
            </p>
            <span className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/10 text-blue-100 border border-white/15 tracking-wider">
              v{APP_VERSION} · Control Presupuestario
            </span>

            {/* Selector Año Presupuestario */}
            <div className="mt-3 w-full bg-[#024a8d] px-3 py-2 rounded-lg border border-white/10 text-left">
              <label className="block text-[10px] uppercase tracking-wider text-blue-200 font-semibold mb-1">
                Ejercicio Presupuestario
              </label>
              <select
                value={anioActivo}
                onChange={e => onChangeAnio(Number(e.target.value))}
                className="w-full bg-white text-[#016098] font-bold text-xs rounded px-2 py-1 focus:outline-none cursor-pointer"
              >
                <option value={2027}>Año Presupuestario 2027</option>
                <option value={2026}>Año Presupuestario 2026</option>
                <option value={2028}>Año Presupuestario 2028</option>
              </select>
            </div>

            {user && (
              <div className="mt-2.5 w-full bg-[#024a8d]/80 px-3 py-1.5 rounded-lg text-xs text-blue-100 flex items-center justify-between gap-2 border border-white/10">
                <div className="flex items-center gap-1.5 min-w-0">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="truncate font-medium" title={user.nombre}>
                    {user.nombre}
                  </span>
                </div>
                <span className="text-[9px] bg-[#39BABD] text-white px-1.5 py-0.5 rounded font-bold uppercase shrink-0">
                  {rolLabel(user.rol)}
                </span>
              </div>
            )}
          </div>

          {/* Navegación */}
          <nav className="space-y-1 text-sm">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 py-2.5 px-3 rounded-lg transition-colors font-semibold ${
                isActive('/') ? 'bg-[#39BABD] text-white shadow-sm' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Dashboard Ejecutivo</span>
            </Link>

            {/* Certificados CDP */}
            <div className="pt-1">
              <button
                onClick={() => setMenuCdpOpen(!menuCdpOpen)}
                className="w-full flex items-center justify-between py-2 px-3 rounded-lg text-white/90 hover:bg-white/10 font-semibold text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <FileCheck2 className="w-4 h-4 shrink-0" />
                  <span>Certificados (CDP)</span>
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${menuCdpOpen ? 'rotate-180' : ''}`} />
              </button>
              {menuCdpOpen && (
                <div className="ml-4 pl-3 border-l border-white/20 space-y-1 mt-1 text-xs">
                  {user?.rol !== 'VISUALIZADOR' && (
                    <Link
                      to="/cdp/nuevo"
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-2 py-2 px-3 rounded-md transition-colors ${
                        isActive('/cdp/nuevo') ? 'bg-[#39BABD] text-white font-bold' : 'text-blue-100 hover:bg-white/10'
                      }`}
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      <span>Solicitar / Emitir CDP</span>
                    </Link>
                  )}
                  <Link
                    to="/cdp"
                    onClick={() => setMobileOpen(false)}
                    className={`block py-2 px-3 rounded-md transition-colors ${
                      isActive('/cdp') ? 'bg-[#39BABD] text-white font-bold' : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    {user?.rol === 'SOLICITANTE' ? 'Mis Solicitudes CDP' : 'Bandeja y Visación CDP'}
                  </Link>
                  <Link
                    to="/verificar"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 py-2 px-3 rounded-md text-blue-100 hover:bg-white/10 transition-colors"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Verificador QR / Folio</span>
                  </Link>
                </div>
              )}
            </div>

            {/* Control Presupuestario */}
            <div className="pt-1">
              <button
                onClick={() => setMenuPptoOpen(!menuPptoOpen)}
                className="w-full flex items-center justify-between py-2 px-3 rounded-lg text-white/90 hover:bg-white/10 font-semibold text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Wallet className="w-4 h-4 shrink-0" />
                  <span>Presupuesto Anual</span>
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${menuPptoOpen ? 'rotate-180' : ''}`} />
              </button>
              {menuPptoOpen && (
                <div className="ml-4 pl-3 border-l border-white/20 space-y-1 mt-1 text-xs">
                  {canSeeBudget && (
                    <Link
                      to="/presupuesto"
                      onClick={() => setMobileOpen(false)}
                      className={`block py-2 px-3 rounded-md transition-colors ${
                        isActive('/presupuesto') ? 'bg-[#39BABD] text-white font-bold' : 'text-blue-100 hover:bg-white/10'
                      }`}
                    >
                      Partidas, Modificaciones y Kardex
                    </Link>
                  )}
                  <Link
                    to="/pac"
                    onClick={() => setMobileOpen(false)}
                    className={`block py-2 px-3 rounded-md transition-colors ${
                      isActive('/pac') ? 'bg-[#39BABD] text-white font-bold' : 'text-blue-100 hover:bg-white/10'
                    }`}
                  >
                    Plan Anual de Compras (PAC)
                  </Link>
                </div>
              )}
            </div>

            {/* Mantenedores */}
            {(canManage || canAdmin) && (
              <div className="pt-1">
                <button
                  onClick={() => setMenuMantOpen(!menuMantOpen)}
                  className="w-full flex items-center justify-between py-2 px-3 rounded-lg text-white/90 hover:bg-white/10 font-semibold text-left cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Settings2 className="w-4 h-4 shrink-0" />
                    <span>Mantenedores</span>
                  </span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${menuMantOpen ? 'rotate-180' : ''}`} />
                </button>
                {menuMantOpen && (
                  <div className="ml-4 pl-3 border-l border-white/20 space-y-1 mt-1 text-xs">
                    <Link
                      to="/mantenedores"
                      onClick={() => setMobileOpen(false)}
                      className={`block py-2 px-3 rounded-md transition-colors ${
                        isActive('/mantenedores') ? 'bg-[#39BABD] text-white font-bold' : 'text-blue-100 hover:bg-white/10'
                      }`}
                    >
                      Líneas, Clasificador y Deptos.
                    </Link>
                    {canAdmin && (
                      <Link
                        to="/configuracion"
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-2 py-2 px-3 rounded-md transition-colors ${
                          isActive('/configuracion') ? 'bg-[#39BABD] text-white font-bold' : 'text-blue-100 hover:bg-white/10'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Parámetros CGR y Usuarios</span>
                      </Link>
                    )}
                  </div>
                )}
              </div>
            )}
          </nav>
        </div>

        {/* Footer Sidebar */}
        <div className="p-3.5 border-t border-white/15 space-y-2">
          <button
            onClick={() => { setShowNotifPanel(true); loadNotifs(); }}
            className="w-full flex items-center justify-between py-2 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-blue-50 text-xs font-semibold transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Bell className="w-3.5 h-3.5 text-[#39BABD]" />
              Notificaciones
            </span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#EB567F] text-white text-[10px] font-extrabold">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setShowPassModal(true)}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-blue-50 text-xs font-semibold transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Cambiar Contraseña
          </button>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#EB567F] hover:bg-[#d6416a] text-white text-xs font-bold shadow transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* Contenido Principal */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden print:h-auto print:overflow-visible">
        <div className="flex-1 overflow-auto p-4 md:p-7 print:p-0">
          <Outlet />
        </div>
      </main>

      {/* Panel Modal Notificaciones */}
      {showNotifPanel && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-200 max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#016098]" />
                <h3 className="text-sm font-extrabold text-[#016098]">Notificaciones del Flujo CDP</h3>
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button onClick={handleMarkAllRead} className="text-[11px] font-bold text-[#39BABD] hover:underline cursor-pointer">
                    Marcar todas leídas
                  </button>
                )}
                <button onClick={() => setShowNotifPanel(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 my-2">
              {notifs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">No tienes notificaciones pendientes.</div>
              ) : (
                notifs.map(n => (
                  <div
                    key={n.id}
                    onClick={() => {
                      if (!n.leida) api.put(`/notificaciones/${n.id}/leer`).then(loadNotifs);
                      setShowNotifPanel(false);
                      navigate('/cdp');
                    }}
                    className={`p-3 cursor-pointer hover:bg-slate-50 transition-colors ${!n.leida ? 'bg-sky-50/70' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#016098]">{n.titulo}</p>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatDate(n.created_at)}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">{n.mensaje}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Cambio de Contraseña */}
      {showPassModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200">
            <h3 className="text-lg font-bold text-[#016098] mb-1">Cambiar Contraseña</h3>
            <p className="text-xs text-slate-500 mb-4">
              Mínimo 10 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 símbolo.
            </p>
            {cpMsg && (
              <div
                className={`p-3 rounded-lg text-xs font-semibold mb-4 ${
                  cpMsg.type === 'ok' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}
              >
                {cpMsg.text}
              </div>
            )}
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contraseña Actual</label>
                <input
                  type="password"
                  required
                  value={cpCurrent}
                  onChange={e => setCpCurrent(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nueva Contraseña</label>
                <input
                  type="password"
                  required
                  value={cpNew}
                  onChange={e => setCpNew(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirmar Nueva Contraseña</label>
                <input
                  type="password"
                  required
                  value={cpConfirm}
                  onChange={e => setCpConfirm(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => { setShowPassModal(false); setCpMsg(null); }}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#016098] hover:bg-[#024a8d] text-white text-xs font-bold cursor-pointer"
                >
                  Actualizar Clave
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
