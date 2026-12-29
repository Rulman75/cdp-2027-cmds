import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend
} from 'recharts';
import {
  FilePlus2,
  Download,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Wallet,
  TrendingUp,
  ShoppingBag,
  RefreshCw
} from 'lucide-react';
import { api, formatCLP, formatDate, estadoBadge, getStoredUser } from '../api';

export default function Dashboard({ anioActivo }: { anioActivo: number }) {
  const user = getStoredUser();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboard = useCallback(() => {
    setLoading(true);
    api
      .get(`/dashboard?anio=${anioActivo}&_t=${Date.now()}`)
      .then(res => setData(res.data))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, [anioActivo]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleExportExcel = async () => {
    try {
      const res = await api.get(`/reportes/exportar-excel?anio=${anioActivo}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `Reporte_CDP_CMDS_${anioActivo}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-500 text-sm font-medium">
        Cargando indicador presupuestario {anioActivo}...
      </div>
    );
  }

  const { kpis, pacResumen, porLinea, porSubtitulo, alertasSaldoBajo, ultimosCdps } = data;
  const chartData = porLinea.slice(0, 8).map((l: any) => ({
    name: l.codigo,
    nombreCompleto: l.nombre,
    Comprometido: Math.round(l.comprometido / 1000000),
    Reservado: Math.round(l.reservado / 1000000),
    Disponible: Math.round(l.disponible / 1000000)
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#016098] text-white">
              INSTRUCTIVO CGR N° IN4 / 2026
            </span>
            <span className="text-xs text-slate-500 font-semibold">Ejercicio Presupuestario {anioActivo}</span>
          </div>
          <h1 className="text-xl font-extrabold text-slate-800 mt-1">
            Panel de Control — Disponibilidad Presupuestaria (CDP)
          </h1>
          <p className="text-xs text-slate-500">
            Saldos vigentes, reservas en trámite, compromisos emitidos y ejecución consolidada por línea de financiamiento.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={fetchDashboard}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
            title="Actualizar indicadores"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#016098]" />
            Actualizar
          </button>
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#016098]" />
            Exportar Excel
          </button>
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
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-l-4 border-l-[#016098]">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-slate-500 font-bold uppercase">Presupuesto Vigente</p>
            <Wallet className="w-4 h-4 text-[#016098]" />
          </div>
          <p className="text-2xl font-extrabold text-slate-800 mt-1">{formatCLP(kpis.totalVigente)}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">{kpis.totalPartidas} partidas activas en {anioActivo}</p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-slate-500 font-bold uppercase">Reservado en Trámite</p>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{formatCLP(kpis.totalReservado)}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {kpis.conteoEstados.INGRESADO} ingresados · {kpis.conteoEstados.ACEPTADO_PPTO} visados Ppto.
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-slate-500 font-bold uppercase">Comprometido (CDP)</p>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{formatCLP(kpis.totalComprometido)}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {kpis.conteoEstados.APROBADO_DAF} certificados oficiales emitidos
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 border-l-4 border-l-[#39BABD]">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-slate-500 font-bold uppercase">Saldo Disponible</p>
            <TrendingUp className="w-4 h-4 text-[#39BABD]" />
          </div>
          <p className="text-2xl font-extrabold text-[#016098] mt-1">{formatCLP(kpis.totalDisponible)}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Ejecución comprometida + reservada: {kpis.porcentajeEjecucion}%
          </p>
        </div>
      </div>

      {/* Resumen en vivo del Plan Anual de Compras (PAC) */}
      {pacResumen && pacResumen.totalItems > 0 && (
        <div className="bg-gradient-to-r from-[#016098] to-[#024a8d] text-white rounded-xl shadow-sm p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-white/15 shrink-0">
              <ShoppingBag className="w-5 h-5 text-[#39BABD]" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-blue-200 font-bold">
                Plan Anual de Compras (PAC {anioActivo}) · Cargado y Activo
              </p>
              <p className="text-xl font-extrabold mt-0.5">
                {formatCLP(pacResumen.totalMontoPac)}{' '}
                <span className="text-xs font-semibold text-blue-200">({pacResumen.totalItems} líneas planificadas)</span>
              </p>
              <p className="text-xs text-blue-100 mt-0.5">
                Subtítulo 22: <strong>{formatCLP(pacResumen.totalSub22)}</strong> · Subtítulo 29:{' '}
                <strong>{formatCLP(pacResumen.totalSub29)}</strong> · Respaldado con CDP:{' '}
                <strong>{formatCLP(pacResumen.totalEmitido + pacResumen.totalReservado)}</strong> ({pacResumen.itemsConCdp}/{pacResumen.totalItems} líneas)
              </p>
            </div>
          </div>
          <Link
            to="/pac"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#39BABD] hover:bg-[#2da3a6] text-white text-xs font-bold shadow shrink-0"
          >
            Ver / Editar PAC {anioActivo} →
          </Link>
        </div>
      )}

      {/* Gráficos */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-800 mb-1">
            Ejecución por Línea de Financiamiento (en MM$)
          </h2>
          <p className="text-xs text-slate-400 mb-4">
            Comparativa entre monto comprometido, reservado en trámite y saldo disponible.
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: any) => `$${Number(val).toLocaleString('es-CL')} MM`} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Comprometido" stackId="a" fill="#016098" radius={[0, 0, 0, 0]} />
                <Bar dataKey="Reservado" stackId="a" fill="#f59e0b" />
                <Bar dataKey="Disponible" stackId="a" fill="#39BABD" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Resumen por Subtítulo CGR */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-800 mb-1">Desglose por Subtítulo CGR</h2>
            <p className="text-xs text-slate-400 mb-4">Subtítulos regulados por Instructivo IN4/2026.</p>
            <div className="space-y-3">
              {porSubtitulo.map((s: any) => {
                const pct = s.vigente > 0 ? Math.round(((s.comprometido + s.reservado) / s.vigente) * 100) : 0;
                return (
                  <div key={s.subtitulo} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="flex justify-between items-center text-xs font-bold text-slate-700">
                      <span>{s.nombre}</span>
                      <span className="text-[#016098]">{pct}%</span>
                    </div>
                    <div className="w-full bg-slate-200 h-2 rounded-full mt-1.5 overflow-hidden">
                      <div
                        className="bg-[#016098] h-full rounded-full"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 mt-1.5">
                      <span>Vigente: {formatCLP(s.vigente)}</span>
                      <span className="font-semibold text-emerald-700">Disp: {formatCLP(s.disponible)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {alertasSaldoBajo.length > 0 && (
            <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200">
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 mb-1">
                <AlertTriangle className="w-4 h-4" />
                Alertas de Saldo Crítico (&le; 20%)
              </div>
              <ul className="space-y-1 text-[11px] text-rose-700">
                {alertasSaldoBajo.slice(0, 3).map((a: any) => (
                  <li key={a.id} className="flex justify-between gap-2">
                    <span className="truncate">{a.linea_codigo} · {a.imputacion_codigo}</span>
                    <span className="font-bold shrink-0">{formatCLP(a.saldo_disponible)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Últimos CDPs */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800">Últimos Certificados / Solicitudes CDP ({anioActivo})</h2>
          <Link to="/cdp" className="text-xs font-bold text-[#016098] hover:text-[#39BABD]">
            Ver bandeja completa →
          </Link>
        </div>
        {ultimosCdps.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Aún no se han emitido solicitudes de CDP para el ejercicio {anioActivo}.{' '}
            <Link to="/cdp/nuevo" className="text-[#016098] font-bold underline">
              Emitir el primero aquí
            </Link>
            .
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-2.5">Código / Folio</th>
                  <th className="px-4 py-2.5">Proyecto / Concepto</th>
                  <th className="px-4 py-2.5">Línea / Imputación</th>
                  <th className="px-4 py-2.5 text-right">Monto</th>
                  <th className="px-4 py-2.5">Fecha</th>
                  <th className="px-4 py-2.5">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ultimosCdps.map((c: any) => {
                  const badge = estadoBadge(c.estado);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono font-bold text-[#016098]">
                        {c.codigo_certificado || `SOL-${c.id}`}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-800 max-w-xs truncate">
                        {c.nombre_proyecto}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        <span className="font-semibold">{c.linea_codigo}</span> · {c.imputacion_codigo}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-800">
                        {formatCLP(c.monto_solicitado)}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">
                        {formatDate(c.fecha_emision || c.fecha_solicitud)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
