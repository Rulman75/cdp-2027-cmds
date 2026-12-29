import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { QrCode, CheckCircle2, XCircle, Search, ArrowLeft } from 'lucide-react';
import { api, formatCLP, formatDate } from '../api';

export default function VerificarCdp() {
  const { codigo: paramCodigo } = useParams();
  const [codigo, setCodigo] = useState(paramCodigo || '');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const verify = async (codeToCheck: string) => {
    const clean = codeToCheck.trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await api.get(`/cdp/verificar/${encodeURIComponent(clean)}`);
      setResult(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'No se encontró un certificado con ese código.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (paramCodigo) verify(paramCodigo);
  }, [paramCodigo]);

  return (
    <div className="min-h-screen bg-[#f4f7f6] flex flex-col items-center justify-center p-4">
      <div className="max-w-xl w-full bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="bg-[#016098] text-white p-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="CMDS" className="w-12 h-auto bg-white p-1.5 rounded-lg" />
            <div>
              <h1 className="text-base font-extrabold">Verificador de Autenticidad CDP</h1>
              <p className="text-xs text-blue-200">CMDS Antofagasta · Instructivo CGR N° IN4/2026</p>
            </div>
          </div>
          <QrCode className="w-8 h-8 text-[#39BABD]" />
        </div>

        <div className="p-6 space-y-5">
          <form
            onSubmit={e => {
              e.preventDefault();
              verify(codigo);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={codigo}
              onChange={e => setCodigo(e.target.value)}
              placeholder="Ingrese Código de Verificación o Folio (Ej: CDP-2027-0001)"
              className="flex-1 px-3.5 py-2.5 border border-slate-300 rounded-lg text-xs font-mono"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#016098] text-white text-xs font-bold cursor-pointer"
            >
              <Search className="w-4 h-4" /> Validar
            </button>
          </form>

          {error && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center gap-3 text-xs font-semibold text-rose-800">
              <XCircle className="w-5 h-5 text-[#EB567F] shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-xl border flex items-center gap-3 ${
                  result.valido
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {result.valido ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-6 h-6 text-[#EB567F] shrink-0" />
                )}
                <div className="text-xs">
                  <p className="font-extrabold">
                    {result.valido
                      ? 'CERTIFICADO AUTÉNTICO Y VIGENTE'
                      : `DOCUMENTO NO VIGENTE (Estado: ${result.certificado.estado})`}
                  </p>
                  <p className="text-[11px] opacity-80">
                    Folio {result.certificado.codigo_certificado} · Verificación {result.certificado.codigo_verificacion}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl text-xs">
                <div className="flex justify-between p-3"><span className="text-slate-500">Entidad</span><strong className="text-right">{result.certificado.entidad}</strong></div>
                <div className="flex justify-between p-3"><span className="text-slate-500">ID Codificador Estado</span><strong className="font-mono">{result.certificado.codigo_estado_id}</strong></div>
                <div className="flex justify-between p-3"><span className="text-slate-500">Fecha de Emisión</span><strong>{formatDate(result.certificado.fecha_emision)}</strong></div>
                <div className="flex justify-between p-3"><span className="text-slate-500">Proyecto / Acto</span><strong className="text-right max-w-xs">{result.certificado.nombre_proyecto}</strong></div>
                <div className="flex justify-between p-3"><span className="text-slate-500">Imputación</span><strong className="text-right max-w-xs">{result.certificado.imputacion}</strong></div>
                <div className="flex justify-between p-3"><span className="text-slate-500">Monto Certificado</span><strong className="text-[#016098] text-sm">{formatCLP(result.certificado.monto_acto)}</strong></div>
                <div className="flex justify-between p-3"><span className="text-slate-500">Suscrito por</span><strong className="text-right">{result.certificado.firmante_nombre} ({result.certificado.firmante_cargo})</strong></div>
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex justify-between text-xs">
            <Link to="/" className="inline-flex items-center gap-1 font-bold text-[#016098] hover:underline">
              <ArrowLeft className="w-3.5 h-3.5" /> Ir al Sistema CDP-2027
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
