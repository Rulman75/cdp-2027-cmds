import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  FileCheck2,
  AlertCircle,
  CheckCircle2,
  Plus,
  Trash2,
  Upload,
  ShieldCheck,
  ShoppingBag,
  Search,
  X
} from 'lucide-react';
import { api, formatCLP, getStoredUser } from '../api';
import SearchableSelect from '../components/SearchableSelect';

export default function NuevoCdp({ anioActivo }: { anioActivo: number }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const user = getStoredUser();
  const canDirect = user && ['ADMIN_SISTEMA', 'DAF'].includes(user.rol);

  const [partidas, setPartidas] = useState<any[]>([]);
  const [pacItems, setPacItems] = useState<any[]>([]);
  const [departamentos, setDepartamentos] = useState<any[]>([]);
  const [firmantes, setFirmantes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedPacId, setSelectedPacId] = useState<string>('');
  const [pacSearch, setPacSearch] = useState<string>('');
  const [pacDropdownOpen, setPacDropdownOpen] = useState<boolean>(false);
  const pacBoxRef = useRef<HTMLDivElement | null>(null);
  const [pacHint, setPacHint] = useState<string>('');
  const [selectedLineaId, setSelectedLineaId] = useState<string>('');
  const [presupuestoId, setPresupuestoId] = useState<string>('');
  const [departamentoId, setDepartamentoId] = useState<string>(String(user?.departamento_id || '1'));
  const [nombreProyecto, setNombreProyecto] = useState('');
  const [monto, setMonto] = useState('');
  const [glosa, setGlosa] = useState('');
  const [infoAdicional, setInfoAdicional] = useState('');

  // Subtítulo 31 (Iniciativas de Inversión)
  const [tipoCodigoInv, setTipoCodigoInv] = useState<'BIP' | 'INI'>('INI');
  const [codigoInv, setCodigoInv] = useState('');
  const [compromisosFuturos, setCompromisosFuturos] = useState<Array<{ anio: string; monto: string }>>([]);

  // Emisión directa DAF
  const [emitirDirecto, setEmitirDirecto] = useState(false);
  const [firmanteId, setFirmanteId] = useState<string>('');

  // Adjunto opcional
  const [archivo, setArchivo] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (pacBoxRef.current && !pacBoxRef.current.contains(ev.target as Node)) {
        setPacDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const applyPacSelection = (pacIdStr: string, pacList: any[], partidasList: any[]) => {
    setSelectedPacId(pacIdStr);
    setPacDropdownOpen(false);
    setPacHint('');
    if (!pacIdStr) {
      setPacSearch('');
      return;
    }
    const item = pacList.find(x => String(x.id) === pacIdStr);
    if (!item) return;
    setPacSearch(`Línea #${item.linea_pac} · [${item.imputacion_codigo}] ${item.producto_servicio}`);
    setNombreProyecto(item.producto_servicio);
    setMonto(String(item.monto_estimado || ''));
    setInfoAdicional(`PAC ${item.anio} Línea #${item.linea_pac} · ${item.tipo_compra} · Asignación referencial ${item.imputacion_codigo}`);

    // Buscar si ya existe una partida presupuestaria cargada para esa imputación
    const matching = partidasList.filter(p => p.imputacion_codigo === item.imputacion_codigo);
    if (matching.length === 1) {
      setSelectedLineaId(String(matching[0].linea_financiamiento_id));
      setPresupuestoId(String(matching[0].id));
      setPacHint(`Partida presupuestaria ${item.imputacion_codigo} preseleccionada automáticamente.`);
    } else if (matching.length > 1) {
      setSelectedLineaId('');
      setPresupuestoId('');
      setPacHint(`Existen ${matching.length} líneas de financiamiento con presupuesto en ${item.imputacion_codigo}. Seleccione la línea correspondiente.`);
    } else {
      setPacHint(`Aún no hay presupuesto cargado en DAF para la imputación ${item.imputacion_codigo}. Puede cargarlo en "Presupuesto Anual" o elegir otra partida vigente.`);
    }
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get(`/presupuestos?anio=${anioActivo}`),
      api.get('/mantenedores/catalogos'),
      api.get(`/pac?anio=${anioActivo}`)
    ])
      .then(([pRes, cRes, pacRes]) => {
        const pList = (pRes.data.data || []).filter((p: any) => p.estado === 'VIGENTE');
        const pacList = pacRes.data.data || [];
        setPartidas(pList);
        setPacItems(pacList);
        setDepartamentos((cRes.data.departamentos || []).filter((d: any) => d.activo));
        const fList = (cRes.data.firmantes || []).filter((f: any) => f.activo);
        setFirmantes(fList);
        const titular = fList.find((f: any) => f.es_titular) || fList[0];
        if (titular) setFirmanteId(String(titular.id));

        const initialPacId = searchParams.get('pacId');
        if (initialPacId) {
          applyPacSelection(initialPacId, pacList, pList);
        }
      })
      .catch(err => setError(err.response?.data?.message || 'Error cargando presupuestos.'))
      .finally(() => setLoading(false));
  }, [anioActivo]);

  // Líneas únicas con presupuesto vigente en el año
  const lineasConPpto = Array.from(
    new Map(
      partidas.map(p => [
        p.linea_financiamiento_id,
        { id: p.linea_financiamiento_id, codigo: p.linea_codigo, nombre: p.linea_nombre, sector: p.linea_sector }
      ])
    ).values()
  );

  const partidasFiltradas = selectedLineaId
    ? partidas.filter(p => String(p.linea_financiamiento_id) === selectedLineaId)
    : partidas;

  const partidaActual = partidas.find(p => String(p.id) === presupuestoId) || null;
  const isSub31 = partidaActual?.subtitulo === '31';
  const montoNum = Number(monto || 0);
  const saldoProyectado = partidaActual ? partidaActual.saldo_disponible - montoNum : 0;
  const excedeSaldo = partidaActual ? montoNum > partidaActual.saldo_disponible : false;

  const handleAddFuturo = () => {
    setCompromisosFuturos(prev => [...prev, { anio: String(anioActivo + prev.length + 1), monto: '' }]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!partidaActual) {
      setError('Seleccione una partida presupuestaria vigente.');
      return;
    }
    if (excedeSaldo) {
      setError('El monto solicitado supera el saldo disponible de la partida.');
      return;
    }
    if (isSub31 && !codigoInv.trim()) {
      setError('Para Subtítulo 31 debe indicar el Código BIP o INI.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/cdp', {
        presupuesto_id: partidaActual.id,
        departamento_id: Number(departamentoId),
        nombre_proyecto: nombreProyecto,
        monto_solicitado: montoNum,
        glosa,
        informacion_adicional: infoAdicional,
        tipo_codigo_inversion: isSub31 ? tipoCodigoInv : undefined,
        codigo_inversion: isSub31 ? codigoInv : undefined,
        compromisos_futuros: isSub31
          ? compromisosFuturos.map(f => ({ anio: Number(f.anio), monto: Number(f.monto || 0) }))
          : [],
        emitir_directo: canDirect && emitirDirecto,
        firmante_id: firmanteId ? Number(firmanteId) : undefined,
        pac_item_id: selectedPacId ? Number(selectedPacId) : undefined
      });

      const createdId = res.data.data?.id;
      if (createdId && archivo) {
        const fd = new FormData();
        fd.append('archivo', archivo);
        await api.post(`/cdp/${createdId}/adjuntos`, fd);
      }

      navigate('/cdp', { state: { flash: res.data.message } });
    } catch (err: any) {
      setError(err.response?.data?.message || 'Error al registrar el CDP.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Cargando partidas presupuestarias {anioActivo}...</div>;
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Cabecera */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#39BABD] text-white">
            EJERCICIO {anioActivo}
          </span>
          <span className="text-xs font-semibold text-slate-500">
            Reserva inmediata de saldo · Cumplimiento CGR IN4/2026
          </span>
        </div>
        <h1 className="text-xl font-extrabold text-slate-800 mt-1">
          Solicitar / Emitir Certificado de Disponibilidad Presupuestaria (CDP)
        </h1>
        <p className="text-xs text-slate-500">
          Seleccione la línea de financiamiento e imputación presupuestaria. El sistema validará el saldo en tiempo real y aplicará el formato oficial CGR según el subtítulo.
        </p>
      </div>

      {error && (
        <div className="bg-rose-50 border-l-4 border-[#EB567F] p-4 rounded-lg flex items-center gap-2.5 text-xs font-semibold text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 text-[#EB567F]" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Formulario Principal */}
        <form onSubmit={handleSubmit} className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-5">
          {/* Buscador Opcional PAC al ir escribiendo */}
          {pacItems.length > 0 && (
            <div ref={pacBoxRef} className="p-4 rounded-xl bg-sky-50/80 border border-sky-200 space-y-2 relative">
              <label className="flex items-center justify-between text-xs font-extrabold text-[#016098]">
                <span className="flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-[#39BABD]" />
                  Cargar desde Plan Anual de Compras — PAC {anioActivo} (Opcional)
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  {pacItems.length} ítems disponibles
                </span>
              </label>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={pacSearch}
                  onFocus={() => setPacDropdownOpen(true)}
                  onChange={e => {
                    setPacSearch(e.target.value);
                    setPacDropdownOpen(true);
                    if (selectedPacId) {
                      setSelectedPacId('');
                      setPacHint('');
                    }
                  }}
                  placeholder="Escriba para buscar por producto, servicio, código (ej. 22-04-009), N° línea o financiamiento..."
                  className="pl-9 pr-9 w-full px-3 py-2 border border-sky-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#016098]"
                />
                {(pacSearch || selectedPacId) && (
                  <button
                    type="button"
                    onClick={() => applyPacSelection('', pacItems, partidas)}
                    title="Limpiar selección PAC (modo manual)"
                    className="absolute right-2.5 top-2 p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

                {pacDropdownOpen && (() => {
                  const q = pacSearch.trim().toLowerCase();
                  const filtered = q
                    ? pacItems.filter(it =>
                        String(it.producto_servicio || '').toLowerCase().includes(q) ||
                        String(it.imputacion_codigo || '').toLowerCase().includes(q) ||
                        String(it.imputacion_nombre || '').toLowerCase().includes(q) ||
                        String(it.linea_codigo || '').toLowerCase().includes(q) ||
                        String(it.linea_pac || '').includes(q)
                      )
                    : pacItems;
                  return (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-64 overflow-y-auto divide-y divide-slate-100">
                      {filtered.length === 0 ? (
                        <div className="p-3 text-xs text-slate-400 text-center">
                          No se encontraron ítems PAC que coincidan con "{pacSearch}".
                        </div>
                      ) : (
                        filtered.slice(0, 40).map(it => (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => applyPacSelection(String(it.id), pacItems, partidas)}
                            className={`w-full text-left px-3 py-2 hover:bg-sky-50 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                              String(it.id) === selectedPacId ? 'bg-sky-50' : ''
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#016098] text-white">
                                  #{it.linea_pac}
                                </span>
                                <span className="font-mono text-[10px] font-bold text-[#016098]">
                                  {it.imputacion_codigo}
                                </span>
                                {it.linea_codigo && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                    {it.linea_codigo}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                                {it.producto_servicio}
                              </p>
                            </div>
                            <span className="text-xs font-extrabold text-emerald-700 whitespace-nowrap shrink-0">
                              {formatCLP(it.monto_estimado)}
                            </span>
                          </button>
                        ))
                      )}
                      {filtered.length > 40 && (
                        <div className="px-3 py-1.5 text-[10px] text-slate-400 text-center bg-slate-50">
                          Mostrando 40 de {filtered.length} resultados — escriba más texto para acotar la búsqueda.
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {pacHint && <p className="text-[11px] font-semibold text-[#016098]">{pacHint}</p>}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                1. Filtrar por Línea de Financiamiento
              </label>
              <SearchableSelect
                value={selectedLineaId}
                onChange={val => {
                  setSelectedLineaId(val);
                  setPresupuestoId('');
                }}
                placeholder={`Todas las líneas (${anioActivo}) — escriba para filtrar...`}
                emptyText="No hay líneas de financiamiento con ese criterio."
                options={lineasConPpto.map(l => ({
                  value: String(l.id),
                  badge: l.codigo,
                  secondaryBadge: l.sector,
                  label: `[${l.codigo}] ${l.nombre}`,
                  searchText: `${l.codigo} ${l.nombre} ${l.sector}`
                }))}
                inputClassName="py-2.5 bg-slate-50 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                2. Departamento / Unidad Solicitante *
              </label>
              <SearchableSelect
                required
                allowClear={false}
                value={departamentoId}
                onChange={val => setDepartamentoId(val)}
                placeholder="Escriba para buscar departamento o unidad..."
                emptyText="No se encontró esa unidad solicitante."
                options={departamentos.map(d => ({
                  value: String(d.id),
                  secondaryBadge: d.sector,
                  label: d.nombre,
                  searchText: `${d.nombre} ${d.sector || ''} ${d.codigo || ''}`
                }))}
                inputClassName="py-2.5 bg-slate-50 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="flex items-center justify-between text-xs font-bold text-slate-700 mb-1.5">
              <span>3. Partida Presupuestaria (Línea + Subtítulo / Ítem / Asignación) *</span>
              <span className="text-[10px] font-semibold text-slate-500">
                {partidasFiltradas.length} partidas disponibles
              </span>
            </label>
            <SearchableSelect
              required
              value={presupuestoId}
              onChange={val => setPresupuestoId(val)}
              placeholder="Escriba código (ej. 22-04-009), nombre de asignación o línea de financiamiento..."
              emptyText="No se encontraron partidas presupuestarias con ese criterio."
              options={partidasFiltradas.map(p => ({
                value: String(p.id),
                badge: p.imputacion_codigo,
                secondaryBadge: p.linea_codigo,
                label: `[${p.linea_codigo}] ${p.imputacion_codigo} · ${p.imputacion_nombre}`,
                sublabel: p.linea_nombre,
                rightText: `Disp: ${formatCLP(p.saldo_disponible)}`,
                rightClassName: p.saldo_disponible > 0 ? 'text-emerald-700' : 'text-rose-600',
                searchText: `${p.linea_codigo} ${p.linea_nombre} ${p.imputacion_codigo} ${p.imputacion_nombre} subt ${p.subtitulo}`
              }))}
              inputClassName="py-2.5"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                4. Nombre del Proyecto, Servicio, Bien o Iniciativa *
              </label>
              <input
                type="text"
                required
                value={nombreProyecto}
                onChange={e => setNombreProyecto(e.target.value)}
                placeholder="Ej: Adquisición de insumos clínicos para red CESFAM primer semestre 2027"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#016098]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                5. Monto del Acto (CLP) *
              </label>
              <input
                type="number"
                required
                min={1}
                step={1}
                value={monto}
                onChange={e => setMonto(e.target.value)}
                placeholder="Ej: 1500000"
                className={`w-full px-3.5 py-2.5 border rounded-lg text-sm font-bold focus:outline-none focus:ring-2 ${
                  excedeSaldo
                    ? 'border-rose-500 bg-rose-50 text-rose-700 focus:ring-rose-500'
                    : 'border-slate-300 focus:ring-[#016098]'
                }`}
              />
            </div>
          </div>

          {/* Bloque específico Subtítulo 31 (CGR IN4/2026 Formato B) */}
          {isSub31 && (
            <div className="p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-4">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#016098]">
                <ShieldCheck className="w-4 h-4" />
                FORMATO B — SUBTÍTULO 31 (INICIATIVAS DE INVERSIÓN · ART. 19 BIS DL 1.263)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Tipo Código *</label>
                  <select
                    value={tipoCodigoInv}
                    onChange={e => setTipoCodigoInv(e.target.value as 'BIP' | 'INI')}
                    className="w-full px-3 py-2 border border-sky-300 rounded-lg text-xs bg-white"
                  >
                    <option value="INI">INI (Iniciativa Municipal)</option>
                    <option value="BIP">BIP (Banco Integrado de Proyectos)</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Código BIP / INI *</label>
                  <input
                    type="text"
                    required
                    value={codigoInv}
                    onChange={e => setCodigoInv(e.target.value)}
                    placeholder="Ej: 40051234-0 o INI-2027-015"
                    className="w-full px-3 py-2 border border-sky-300 rounded-lg text-xs bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[11px] font-bold text-slate-700">
                    Compromisos Futuros por Año (Opcional — Art. 19 bis)
                  </label>
                  <button
                    type="button"
                    onClick={handleAddFuturo}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#016098] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Agregar Anualidad
                  </button>
                </div>
                {compromisosFuturos.map((cf, idx) => (
                  <div key={idx} className="flex items-center gap-2 mb-2">
                    <input
                      type="number"
                      value={cf.anio}
                      onChange={e => {
                        const copy = [...compromisosFuturos];
                        copy[idx].anio = e.target.value;
                        setCompromisosFuturos(copy);
                      }}
                      placeholder="Año"
                      className="w-28 px-2.5 py-1.5 border border-sky-300 rounded text-xs bg-white"
                    />
                    <input
                      type="number"
                      value={cf.monto}
                      onChange={e => {
                        const copy = [...compromisosFuturos];
                        copy[idx].monto = e.target.value;
                        setCompromisosFuturos(copy);
                      }}
                      placeholder="Monto CLP"
                      className="flex-1 px-2.5 py-1.5 border border-sky-300 rounded text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setCompromisosFuturos(prev => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Glosa Presupuestaria</label>
              <textarea
                rows={2}
                value={glosa}
                onChange={e => setGlosa(e.target.value)}
                placeholder="Detalle de cobertura o imputación complementaria..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#016098]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Información Adicional (Opcional en Certificado CGR)
              </label>
              <textarea
                rows={2}
                value={infoAdicional}
                onChange={e => setInfoAdicional(e.target.value)}
                placeholder="N° Memo, Licitación ID Mercado Público, convenio..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-[#016098]"
              />
            </div>
          </div>

          {/* Adjunto */}
          <div className="p-3.5 rounded-lg bg-slate-50 border border-dashed border-slate-300 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <Upload className="w-4 h-4 text-[#016098]" />
              <span>{archivo ? `Adjunto: ${archivo.name}` : 'Adjuntar respaldo documental (cotización, memo o bases — opcional)'}</span>
            </div>
            <label className="px-3 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-bold text-[#016098] hover:bg-slate-100 cursor-pointer shrink-0">
              Seleccionar Archivo
              <input
                type="file"
                className="hidden"
                onChange={e => setArchivo(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          {/* Emisión directa para DAF / Admin */}
          {canDirect && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emitirDirecto}
                  onChange={e => setEmitirDirecto(e.target.checked)}
                  className="w-4 h-4 accent-[#016098]"
                />
                <span className="text-xs font-bold text-emerald-900">
                  Emisión Directa DAF (Omitir bandeja intermedia, asignar N° correlativo oficial y emitir PDF inmediatamente)
                </span>
              </label>
              {emitirDirecto && (
                <div>
                  <label className="block text-[11px] font-bold text-emerald-800 mb-1">
                    Funcionario Competente que Suscribe el Certificado
                  </label>
                  <select
                    value={firmanteId}
                    onChange={e => setFirmanteId(e.target.value)}
                    className="w-full px-3 py-2 border border-emerald-300 rounded-lg text-xs bg-white"
                  >
                    {firmantes.map(f => (
                      <option key={f.id} value={f.id}>
                        {f.nombre_completo} — {f.cargo} ({f.calidad_juridica})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/cdp')}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || excedeSaldo || !partidaActual}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#016098] hover:bg-[#024a8d] text-white text-xs font-bold shadow cursor-pointer disabled:opacity-50"
            >
              <FileCheck2 className="w-4 h-4" />
              {submitting
                ? 'Procesando...'
                : emitirDirecto
                ? 'Emitir Certificado Oficial'
                : 'Ingresar Solicitud y Reservar Saldo'}
            </button>
          </div>
        </form>

        {/* Panel Lateral: Simulación Oficial CGR IN4/2026 */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 h-fit space-y-4">
          <div className="border-b border-slate-200 pb-3">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#39BABD]">
              Vista Previa Presupuestaria
            </span>
            <h2 className="text-sm font-extrabold text-[#016098]">
              Simulación Cuadro CGR IN4/2026
            </h2>
          </div>

          {!partidaActual ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Seleccione una partida presupuestaria para visualizar el presupuesto vigente, comprometido y saldo final proyectado.
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-[10px] uppercase font-bold text-slate-400">Formato Aplicable</p>
                <p className="font-bold text-[#016098] mt-0.5">
                  {isSub31 ? 'Formato B — Subtítulo 31 (Inversión)' : `Formato A — Subtítulo ${partidaActual.subtitulo}`}
                </p>
                <p className="text-[11px] text-slate-600 mt-1">
                  {partidaActual.linea_nombre} · <strong>{partidaActual.imputacion_codigo}</strong>
                </p>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                <div className="flex justify-between p-2.5 bg-white">
                  <span className="text-slate-600">Monto total presupuesto</span>
                  <span className="font-bold text-slate-800">{formatCLP(partidaActual.monto_vigente)}</span>
                </div>
                <div className="flex justify-between p-2.5 bg-slate-50">
                  <span className="text-slate-600">Comprometido a la fecha</span>
                  <span className="font-semibold text-slate-700">{formatCLP(partidaActual.monto_comprometido)}</span>
                </div>
                <div className="flex justify-between p-2.5 bg-white">
                  <span className="text-slate-600">Reservado en trámite</span>
                  <span className="font-semibold text-amber-600">{formatCLP(partidaActual.monto_reservado)}</span>
                </div>
                <div className="flex justify-between p-2.5 bg-slate-50">
                  <span className="text-slate-600">Disponible actual</span>
                  <span className="font-bold text-emerald-700">{formatCLP(partidaActual.saldo_disponible)}</span>
                </div>
                <div className="flex justify-between p-2.5 bg-white">
                  <span className="text-slate-600">Monto de este acto</span>
                  <span className="font-bold text-[#016098]">{formatCLP(montoNum)}</span>
                </div>
                <div className={`flex justify-between p-3 font-extrabold ${excedeSaldo ? 'bg-rose-50 text-rose-700' : 'bg-sky-50 text-[#016098]'}`}>
                  <span>Saldo final proyectado</span>
                  <span>{formatCLP(saldoProyectado)}</span>
                </div>
              </div>

              {excedeSaldo ? (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Sobregiro bloqueado: el monto excede el saldo disponible de la partida.</span>
                </div>
              ) : montoNum > 0 ? (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Disponibilidad verificada. Al ingresar se reservará este monto en el Kardex presupuestario.</span>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
