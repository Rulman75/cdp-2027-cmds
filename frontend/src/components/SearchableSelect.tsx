import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Search, X, ChevronDown } from 'lucide-react';

export interface SearchableOption {
  value: string;
  label: string;
  badge?: string;
  secondaryBadge?: string;
  sublabel?: string;
  rightText?: string;
  rightClassName?: string;
  searchText?: string;
}

interface SearchableSelectProps {
  options: SearchableOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  required?: boolean;
  allowClear?: boolean;
  maxVisible?: number;
  className?: string;
  inputClassName?: string;
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Escriba para buscar...',
  emptyText = 'Sin coincidencias.',
  required = false,
  allowClear = true,
  maxVisible = 50,
  className = '',
  inputClassName = ''
}: SearchableSelectProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find(o => o.value === value) || null,
    [options, value]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  // Sincroniza el texto mostrado cuando cambia el valor externamente y el menú está cerrado
  useEffect(() => {
    if (!open) {
      setQuery(selectedOption ? selectedOption.label : '');
    }
  }, [selectedOption, open]);

  // Cierra al hacer clic fuera
  useEffect(() => {
    const onDocMouseDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
        setQuery(selectedOption ? selectedOption.label : '');
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [selectedOption]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    // Si el texto coincide exactamente con la opción ya seleccionada, mostrar todo el listado al abrir
    if (!q || (selectedOption && normalize(selectedOption.label) === q)) {
      return options;
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return options.filter(opt => {
      const haystack = normalize(
        [opt.badge, opt.secondaryBadge, opt.label, opt.sublabel, opt.searchText]
          .filter(Boolean)
          .join(' ')
      );
      return tokens.every(t => haystack.includes(t));
    });
  }, [options, query, selectedOption]);

  const handleSelect = (opt: SearchableOption) => {
    onChange(opt.value);
    setQuery(opt.label);
    setOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    setQuery('');
    setOpen(true);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Input oculto para mantener validación nativa HTML5 cuando required=true */}
      {required && (
        <input
          type="text"
          tabIndex={-1}
          required
          value={value}
          onChange={() => {}}
          onFocus={() => inputRef.current?.focus()}
          className="sr-only"
          aria-hidden="true"
        />
      )}

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => {
            setOpen(true);
            // Selecciona el texto actual para que al empezar a escribir se reemplace de inmediato
            if (selectedOption && query === selectedOption.label) {
              setTimeout(() => inputRef.current?.select(), 0);
            }
          }}
          onChange={e => {
            setQuery(e.target.value);
            setOpen(true);
            if (value && e.target.value === '') {
              onChange('');
            }
          }}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              setOpen(false);
              setQuery(selectedOption ? selectedOption.label : '');
              inputRef.current?.blur();
            } else if (e.key === 'Enter' && open && filtered.length > 0) {
              e.preventDefault();
              handleSelect(filtered[0]);
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          className={`w-full pl-8 pr-14 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#016098] ${inputClassName}`}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {allowClear && (value || query) && (
            <button
              type="button"
              onClick={handleClear}
              title="Limpiar selección"
              className="p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={() => {
              const next = !open;
              setOpen(next);
              if (next) inputRef.current?.focus();
            }}
            className="p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute z-40 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-64 overflow-y-auto divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="p-3 text-xs text-slate-400 text-center">{emptyText}</div>
          ) : (
            filtered.slice(0, maxVisible).map(opt => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => handleSelect(opt)}
                  className={`w-full text-left px-3 py-2 hover:bg-sky-50 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected ? 'bg-sky-50/90' : ''
                  }`}
                >
                  <div className="min-w-0">
                    {(opt.badge || opt.secondaryBadge) && (
                      <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                        {opt.badge && (
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#016098] text-white">
                            {opt.badge}
                          </span>
                        )}
                        {opt.secondaryBadge && (
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {opt.secondaryBadge}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="text-xs font-semibold text-slate-800 truncate">{opt.label}</p>
                    {opt.sublabel && (
                      <p className="text-[11px] text-slate-500 truncate">{opt.sublabel}</p>
                    )}
                  </div>
                  {opt.rightText && (
                    <span
                      className={`text-xs font-extrabold whitespace-nowrap shrink-0 ${
                        opt.rightClassName || 'text-emerald-700'
                      }`}
                    >
                      {opt.rightText}
                    </span>
                  )}
                </button>
              );
            })
          )}
          {filtered.length > maxVisible && (
            <div className="px-3 py-1.5 text-[10px] text-slate-400 text-center bg-slate-50">
              Mostrando {maxVisible} de {filtered.length} resultados — escriba más texto para acotar la búsqueda.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
