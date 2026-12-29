import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Lock, User, QrCode, CheckCircle2, KeyRound } from 'lucide-react';
import { api, APP_VERSION } from '../api';

export default function Login() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Cambio obligatorio de contraseña (debe_cambiar_clave = true)
  const [mustChange, setMustChange] = useState(false);
  const [pendingToken, setPendingToken] = useState('');
  const [pendingUser, setPendingUser] = useState<any>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const pwdChecks = [
    { ok: newPassword.length >= 10, label: 'Mínimo 10 caracteres' },
    { ok: /[A-Z]/.test(newPassword), label: 'Al menos 1 mayúscula' },
    { ok: /[a-z]/.test(newPassword), label: 'Al menos 1 minúscula' },
    { ok: /[0-9]/.test(newPassword), label: 'Al menos 1 número' },
    { ok: /[^A-Za-z0-9]/.test(newPassword), label: 'Al menos 1 símbolo (!@#$...)' }
  ];
  const pwdValid = pwdChecks.every(c => c.ok);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password.trim()) {
      setError('Ingrese su usuario/correo institucional y contraseña.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { username, password });
      if (res.data.status === 'ok') {
        if (res.data.user?.debe_cambiar_clave) {
          setPendingToken(res.data.token);
          setPendingUser(res.data.user);
          setMustChange(true);
        } else {
          localStorage.setItem('cdp_token', res.data.token);
          localStorage.setItem('cdp_user', JSON.stringify(res.data.user));
          navigate('/');
        }
      } else {
        setError(res.data.message || 'Error al iniciar sesión.');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error de conexión con el servidor CDP-2027.');
    } finally {
      setLoading(false);
    }
  };

  const handleMandatoryChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!pwdValid) {
      setError('La nueva contraseña no cumple la política de seguridad CMDS.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }
    setLoading(true);
    try {
      await api.post(
        '/auth/change-password',
        { currentPassword: password, newPassword },
        { headers: { Authorization: `Bearer ${pendingToken}` } }
      );
      localStorage.setItem('cdp_token', pendingToken);
      localStorage.setItem('cdp_user', JSON.stringify({ ...pendingUser, debe_cambiar_clave: false }));
      navigate('/');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error actualizando contraseña.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f7f6] flex flex-col justify-center items-center p-4">
      <div className="max-w-4xl w-full bg-white rounded-2xl shadow-xl overflow-hidden flex flex-col md:flex-row border border-slate-200">
        {/* Panel Izquierdo Corporativo CMDS */}
        <div className="md:w-1/2 bg-[#016098] text-white p-10 flex flex-col justify-between items-center text-center relative overflow-hidden">
          <div className="pointer-events-none absolute -top-20 -left-20 w-64 h-64 rounded-full bg-white opacity-5" />
          <div className="pointer-events-none absolute -bottom-20 -right-20 w-80 h-80 rounded-full bg-[#39BABD] opacity-20" />

          <div className="z-10 mt-4 flex flex-col items-center">
            <img
              src="/logo.png"
              alt="Logo CMDS"
              className="w-36 h-auto mb-5 bg-white p-3 rounded-xl shadow-md"
              onError={e => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
            <h1 className="text-3xl font-extrabold tracking-tight text-yellow-400">CMDS · CDP</h1>
            <h2 className="text-base font-medium text-blue-100 mt-1">
              Corporación Municipal de Desarrollo Social de Antofagasta
            </h2>
          </div>

          <div className="z-10 my-7 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#39BABD]/25 border border-[#39BABD]/40 text-blue-50">
              <ShieldCheck className="w-3.5 h-3.5 text-[#39BABD]" />
              Instructivo CGR N° IN4 / 2026
            </span>
            <p className="text-base font-bold text-white leading-snug">
              Sistema Corporativo de Certificados de Disponibilidad Presupuestaria
            </p>
            <p className="text-xs text-blue-200">
              Control de presupuestos por línea de financiamiento, subtítulos 22, 24, 29, 31 y 33, flujo Presupuesto–DAF y emisión oficial con QR.
            </p>
            <div className="pt-1">
              <span className="inline-block px-3 py-1 rounded-full bg-white/15 border border-white/20 text-xs font-mono text-blue-50">
                Versión v{APP_VERSION}
              </span>
            </div>
          </div>

          <div className="z-10 text-[11px] text-blue-200">
            &copy; {new Date().getFullYear()} CMDS Antofagasta · Dirección de Administración y Finanzas / TI
          </div>
        </div>

        {/* Panel Derecho Formulario */}
        <div className="md:w-1/2 p-8 md:p-11 flex flex-col justify-center bg-white">
          {!mustChange ? (
            <>
              <div className="mb-7">
                <h2 className="text-2xl font-extrabold text-[#1e293b]">Iniciar Sesión</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Ingresa tus credenciales institucionales para acceder al módulo CDP-2027.
                </p>
              </div>

              {error && (
                <div className="mb-5 bg-[#EB567F]/10 border-l-4 border-[#EB567F] p-3.5 rounded-md text-xs font-semibold text-[#EB567F]">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">
                    Usuario, RUT o Correo Institucional
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      placeholder="Ej: admin, daf@cmds.cl o 10633447"
                      className="pl-10 w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#016098] focus:bg-white text-sm"
                      disabled={loading}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5">
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••••"
                      className="pl-10 w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#016098] focus:bg-white text-sm"
                      disabled={loading}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 bg-[#016098] hover:bg-[#024a8d] text-white font-bold rounded-lg shadow-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Autenticando...' : 'Ingresar al Sistema'}
                </button>
              </form>

              <div className="mt-7 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>¿Validar un certificado?</span>
                <Link
                  to="/verificar"
                  className="inline-flex items-center gap-1.5 font-bold text-[#016098] hover:text-[#39BABD]"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Verificador Público CDP
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="mb-5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold mb-2">
                  <KeyRound className="w-3.5 h-3.5" /> Seguridad Institucional
                </div>
                <h2 className="text-xl font-extrabold text-[#1e293b]">Cambio Obligatorio de Contraseña</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Hola <strong>{pendingUser?.nombre}</strong>. Por seguridad, debes definir una nueva contraseña personal antes de ingresar.
                </p>
              </div>

              {error && (
                <div className="mb-4 bg-[#EB567F]/10 border-l-4 border-[#EB567F] p-3 rounded-md text-xs font-semibold text-[#EB567F]">
                  {error}
                </div>
              )}

              <form onSubmit={handleMandatoryChange} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Nueva Contraseña *</label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Confirmar Nueva Contraseña *</label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm"
                  />
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-[11px]">
                  {pwdChecks.map((c, idx) => (
                    <div key={idx} className={`flex items-center gap-1.5 font-semibold ${c.ok ? 'text-emerald-700' : 'text-slate-400'}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{c.label}</span>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={loading || !pwdValid}
                  className="w-full py-2.5 px-4 bg-[#016098] hover:bg-[#024a8d] text-white font-bold rounded-lg shadow cursor-pointer disabled:opacity-50 text-sm"
                >
                  {loading ? 'Guardando...' : 'Guardar Nueva Contraseña e Ingresar'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
