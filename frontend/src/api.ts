import axios from 'axios';

export const APP_VERSION = '1.0.0';

export const api = axios.create({
  baseURL: '/api'
});

api.interceptors.request.use(config => {
  const token = localStorage.getItem('cdp_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401 && !window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/verificar')) {
      localStorage.removeItem('cdp_token');
      localStorage.removeItem('cdp_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export interface UserSession {
  id: number;
  username: string;
  email: string;
  rut?: string;
  nombre: string;
  cargo?: string;
  rol: 'ADMIN_SISTEMA' | 'DAF' | 'PRESUPUESTO' | 'SOLICITANTE' | 'VISUALIZADOR';
  departamento_id?: number;
  departamento_nombre?: string;
  debe_cambiar_clave?: boolean;
}

export function getStoredUser(): UserSession | null {
  try {
    const raw = localStorage.getItem('cdp_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function formatCLP(n: number | string | null | undefined): string {
  const num = Number(n || 0);
  return `$${num.toLocaleString('es-CL')}`;
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function estadoBadge(estado: string): { label: string; cls: string } {
  switch (estado) {
    case 'INGRESADO':
      return { label: 'Ingresado (Reservado)', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
    case 'ACEPTADO_PPTO':
      return { label: 'Visado Presupuesto', cls: 'bg-sky-100 text-sky-800 border-sky-200' };
    case 'APROBADO_DAF':
      return { label: 'Aprobado DAF · Emitido', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
    case 'OBSERVADO_PPTO':
      return { label: 'Observado Ppto. (Editable)', cls: 'bg-orange-100 text-orange-800 border-orange-300' };
    case 'OBSERVADO_DAF':
      return { label: 'Observado DAF (Editable)', cls: 'bg-orange-100 text-orange-800 border-orange-300' };
    case 'RECHAZADO_PPTO':
      return { label: 'Rechazado Presupuesto', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
    case 'RECHAZADO_DAF':
      return { label: 'Rechazado DAF', cls: 'bg-rose-100 text-rose-800 border-rose-200' };
    case 'ANULADO':
      return { label: 'Anulado', cls: 'bg-slate-200 text-slate-700 border-slate-300' };
    default:
      return { label: estado || '—', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
  }
}

export function rolLabel(rol?: string): string {
  switch (rol) {
    case 'ADMIN_SISTEMA': return 'Admin Sistema';
    case 'DAF': return 'Dirección DAF';
    case 'PRESUPUESTO': return 'Presupuesto';
    case 'SOLICITANTE': return 'Solicitante';
    case 'VISUALIZADOR': return 'Auditor / Lectura';
    default: return rol || '';
  }
}
