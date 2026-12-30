import { useState, useEffect, useCallback } from 'react';
import {
  Plus, Minus, Trash2, X, Package, Wrench, Users, Clock, Eye, FileText,
  Pencil, AlertCircle, Loader2, ClipboardList, GanttChartSquare, Percent,
  Download, Save, Printer, Ruler, Search, ChevronDown, CheckCircle2,
} from 'lucide-react';
import {
  authHeaders,
  apiGetClientes, apiCreateCliente, apiUpdateCliente, apiDeleteCliente,
  apiGetArticulos, apiCreateArticulo, apiUpdateArticulo, apiDeleteArticulo,
  apiGetHerramientas, apiCreateHerramienta, apiUpdateHerramienta, apiDeleteHerramienta,
  apiGetCotizaciones, apiCreateCotizacion, apiUpdateCotizacion, apiDeleteCotizacion,
  apiCreateTarea, apiCreateTrabajo,
  apiCreateGanttProyecto, apiCreateGanttTarea,
} from '../../utils/api';
import { generateCotizacionPDF } from '../../utils/pdfGenerator';
import { generateCotizacionWord } from '../../utils/wordGenerator';

// ── Costos de tiempo (hardcoded) ──────────────────────────────────────────────
const COSTOS_TIEMPO = {
  'Renta oficina':   { hr: 14.58,  dia: 116.67,  semana: 875.00,   mes: 3500.00   },
  'Renta de bodega': { hr: 25.00,  dia: 600.00,  semana: 4500.00,  mes: 18000.00  },
  'Luz':             { hr: 4.17,   dia: 100.00,  semana: 750.00,   mes: 3000.00   },
  'Agua':            { hr: 1.25,   dia: 30.00,   semana: 225.00,   mes: 900.00    },
  'Equipo':          { hr: 4.17,   dia: 100.00,  semana: 750.00,   mes: 3000.00   },
  'Insumos':         { hr: 0.69,   dia: 16.67,   semana: 125.00,   mes: 500.00    },
  'Sueldos':         { hr: 708.33, dia: 5666.67, semana: 34000.00, mes: 136000.00 },
  'Gasolina':        { hr: 6.94,   dia: 166.67,  semana: 1250.00,  mes: 5000.00   },
  'Seguro':          { hr: 114.58, dia: 916.67,  semana: 6875.00,  mes: 27500.00  },
  'Carro':           { hr: 33.33,  dia: 266.67,  semana: 2000.00,  mes: 8000.00   },
  'Varios':          { hr: 41.67,  dia: 333.33,  semana: 2500.00,  mes: 10000.00  },
};

const ESTADO_MAP = {
  pendiente: { label: 'Pendiente', cls: 'bg-yellow-100 text-yellow-700' },
  aprobada:  { label: 'Aprobada',  cls: 'bg-green-100  text-green-700'  },
  rechazada: { label: 'Rechazada', cls: 'bg-red-100    text-red-700'    },
};

// Convierte todos los periodos de tiempo a días equivalentes para renta de herramientas
const calcTotalDias = (horas, dias, semanas, meses) =>
  (horas / 8) + dias + (semanas * 7) + (meses * 30);

const AREAS_GANTT = ['Operaciones','IT','Administración','Comercial','Producción','Mantenimiento','Diseño','Otro'];
const addDateDays = (str, n) => { const d = new Date(str + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toISOString().split('T')[0]; };

const uid      = () => Math.random().toString(36).slice(2);
const fmt      = (n) => `$${Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate  = (d) => d ? new Date(d).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const inputCls = 'w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-medium focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100';
const Field = ({ label, children }) => (
  <div>
    <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">{label}</label>
    {children}
  </div>
);

// ── Helpers ───────────────────────────────────────────────────────────────────
const Spinner = () => <div className="flex justify-center py-12"><Loader2 size={28} className="animate-spin text-blue-500" /></div>;
const ErrorMsg = ({ msg }) => (
  <div className="flex items-center gap-2 bg-red-50 border border-red-100 text-red-600 rounded-xl px-4 py-3 text-sm font-semibold">
    <AlertCircle size={15} /> {msg}
  </div>
);

// ── Section card wrapper con acordeón animado y paso numerado ──
const SectionCard = ({
  step, icon, title, subtitle, accent = 'blue', badge, summaryText,
  open = true, onToggle, delay = 0, children,
}) => {
  const accents = {
    blue:   { iconBg: 'bg-blue-50 text-blue-600 ring-blue-100',     dot: 'bg-blue-600',   pill: 'bg-blue-50 text-blue-700 border-blue-200/70'     },
    amber:  { iconBg: 'bg-amber-50 text-amber-600 ring-amber-100',  dot: 'bg-amber-500',  pill: 'bg-amber-50 text-amber-700 border-amber-200/70'  },
    green:  { iconBg: 'bg-emerald-50 text-emerald-600 ring-emerald-100', dot: 'bg-emerald-600', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
    violet: { iconBg: 'bg-violet-50 text-violet-600 ring-violet-100', dot: 'bg-violet-600', pill: 'bg-violet-50 text-violet-700 border-violet-200/70' },
    slate:  { iconBg: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-700',  pill: 'bg-slate-100 text-slate-700 border-slate-200'    },
  };
  const a = accents[accent] || accents.blue;
  const clickable = typeof onToggle === 'function';

  return (
    <div
      className="bg-white rounded-2xl border border-slate-200/75 shadow-sm hover:shadow-md transition-shadow duration-300 overflow-hidden cot-card-in"
      style={{ animationDelay: `${delay}ms` }}
    >
      <button
        type="button"
        onClick={clickable ? onToggle : undefined}
        className={`w-full flex items-center gap-3 px-4 sm:px-5 py-3.5 text-left transition-colors ${
          clickable ? 'hover:bg-slate-50/90 cursor-pointer' : 'cursor-default'
        } ${open ? 'border-b border-slate-100 bg-slate-50/55' : 'bg-white'}`}
      >
        {step != null && (
          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-black text-white flex-shrink-0 shadow-sm ${a.dot}`}>
            {step}
          </span>
        )}
        <span className={`w-8 h-8 rounded-xl ring-1 flex items-center justify-center flex-shrink-0 ${a.iconBg}`}>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-slate-800 text-sm truncate">{title}</span>
            {badge != null && (
              <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-full text-white flex-shrink-0 cot-pop ${a.dot}`}>
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">{subtitle}</p>
          )}
        </div>
        {summaryText && (
          <span className={`hidden sm:inline-flex text-[11px] font-extrabold px-2.5 py-1 rounded-full border whitespace-nowrap tabular-nums flex-shrink-0 ${a.pill}`}>
            {summaryText}
          </span>
        )}
        {clickable && (
          <ChevronDown
            size={16}
            className={`text-slate-400 flex-shrink-0 transition-transform duration-300 ${open ? 'rotate-180' : 'rotate-0'}`}
          />
        )}
      </button>

      <div className="cot-accordion" data-open={String(open)}>
        <div className="cot-accordion-inner">
          <div className="p-4 sm:p-5">{children}</div>
        </div>
      </div>
    </div>
  );
};

// ── Modal de planificación Gantt al aprobar ───────────────────────────────────
const GanttPlanModal = ({ cot, trabajadores, onClose }) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const diasEstimados = Math.max(
    Math.ceil(calcTotalDias(cot.horas || 0, cot.dias || 0, cot.semanas || 0, cot.meses || 0)), 1
  );
  const inputCls2 = 'w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-medium focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100';

  const [form, setForm] = useState({
    nombre:       cot.descripcion?.slice(0, 80) || `Trabajo: ${cot.clientes?.nombre || 'Cliente'}`,
    descripcion:  cot.descripcion || '',
    responsable:  cot.empleados?.[0]?.nombre || '',
    area:         'Operaciones',
    fecha_inicio: todayStr,
    fecha_fin:    addDateDays(todayStr, diasEstimados),
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr]       = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleCreate = async () => {
    if (!form.nombre.trim() || !form.fecha_inicio || !form.fecha_fin) {
      setErr('Nombre, fecha de inicio y fin son requeridos.'); return;
    }
    setSaving(true); setErr('');
    try {
      const proyecto = await apiCreateGanttProyecto({
        nombre:      `${cot.clientes?.nombre || 'Cliente'} — ${cot.folio || 'Cot'}`,
        descripcion: cot.descripcion || '',
        color:       '#3b82f6',
      });
      await apiCreateGanttTarea({
        proyecto_id:  proyecto.id,
        nombre:       form.nombre.trim(),
        descripcion:  form.descripcion.trim(),
        responsable:  form.responsable,
        area:         form.area,
        fecha_inicio: form.fecha_inicio,
        fecha_fin:    form.fecha_fin,
        porcentaje:   0,
        color:        '#3b82f6',
        orden:        0,
        prioridad:    'media',
      });
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[550] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md z-10">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-100 flex items-center justify-center">
              <GanttChartSquare size={16} className="text-blue-600" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-800 leading-tight">Planificar en Gantt</h3>
              <p className="text-[11px] text-slate-400">Se creará un diagrama para esta cotización</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100"><X size={16} className="text-slate-500" /></button>
        </div>

        <div className="px-6 py-5 space-y-4 max-h-[65vh] overflow-y-auto">
          {err && <div className="flex items-center gap-2 bg-red-50 border border-red-100 text-red-600 rounded-xl px-3 py-2 text-xs font-semibold"><AlertCircle size={13} />{err}</div>}

          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Nombre de la tarea *</label>
            <input value={form.nombre} onChange={e => set('nombre', e.target.value)} className={inputCls2} placeholder="Ej. Instalación eléctrica" />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Descripción</label>
            <textarea value={form.descripcion} onChange={e => set('descripcion', e.target.value)}
              rows={2} className={inputCls2 + ' resize-none'} placeholder="Detalles del trabajo…" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Responsable</label>
              <select value={form.responsable} onChange={e => set('responsable', e.target.value)} className={inputCls2}>
                <option value="">— Sin asignar —</option>
                {(cot.empleados || []).map(e => <option key={e.id} value={e.nombre}>{e.nombre}</option>)}
                {trabajadores.filter(u => !(cot.empleados || []).find(e => e.nombre === u.name)).map(u => (
                  <option key={u.id} value={u.name}>{u.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Área</label>
              <select value={form.area} onChange={e => set('area', e.target.value)} className={inputCls2}>
                {AREAS_GANTT.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Fecha inicio *</label>
              <input type="date" value={form.fecha_inicio} onChange={e => set('fecha_inicio', e.target.value)} className={inputCls2} />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Fecha fin *</label>
              <input type="date" value={form.fecha_fin} min={form.fecha_inicio} onChange={e => set('fecha_fin', e.target.value)} className={inputCls2} />
            </div>
          </div>

          <div className="bg-blue-50 rounded-xl px-4 py-3 text-xs text-blue-700 font-medium">
            Duración estimada de cotización: <span className="font-black">{diasEstimados} día{diasEstimados !== 1 ? 's' : ''}</span>
          </div>
        </div>

        <div className="px-6 pb-5 flex gap-3 justify-end border-t border-slate-100 pt-4">
          <button onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50">Omitir</button>
          <button onClick={handleCreate} disabled={saving}
            className="flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-60 transition-all">
            {saving ? <Loader2 size={13} className="animate-spin" /> : <GanttChartSquare size={13} />}
            Crear en Gantt
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Catálogo genérico CRUD ────────────────────────────────────────────────────
const CatalogoManager = ({ title, items, loading, error, columns, onAdd, onEdit, onDelete, addForm }) => {
  const [showAdd,    setShowAdd]    = useState(false);
  const [editItem,   setEditItem]   = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);
  const [search,     setSearch]     = useState('');
  const [filterCat,  setFilterCat]  = useState('todos');

  const filtered = items.filter(item => {
    const matchesSearch = columns.some(col => String(item[col.key] || '').toLowerCase().includes(search.toLowerCase()));
    const matchesCat = filterCat === 'todos' || item.categoria === filterCat;
    return matchesSearch && matchesCat;
  });

  const categories = [...new Set(items.map(i => i.categoria))].filter(Boolean).sort();

  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-5 gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-slate-800">{title}</h2>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{filtered.length} registros encontrados</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <input type="text" placeholder="Buscar..." value={search} onChange={e => setSearch(e.target.value)}
              className="pl-8 pr-4 py-1.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-400 w-48" />
            <Package className="absolute left-2.5 top-2 text-slate-400" size={14} />
          </div>
          <button onClick={() => setShowAdd(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition-all">
            <Plus size={14} /> Agregar
          </button>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-4 no-scrollbar">
          <button 
            onClick={() => setFilterCat('todos')}
            className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all ${
              filterCat === 'todos' ? 'bg-slate-800 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
            }`}
          >
            Todos
          </button>
          {categories.map(cat => (
            <button 
              key={cat}
              onClick={() => setFilterCat(cat)}
              className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-all ${
                filterCat === cat ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-500 hover:border-blue-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {error && <ErrorMsg msg={error} />}
      {showAdd && addForm({ onSave: async (d) => { await onAdd(d); setShowAdd(false); }, onClose: () => setShowAdd(false) })}
      {editItem && addForm({ initial: editItem, isEdit: true, onSave: async (d) => { await onEdit(editItem.id, d); setEditItem(null); }, onClose: () => setEditItem(null) })}

      {loading ? <Spinner /> : (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          {filtered.length === 0 ? (
            <p className="text-center text-slate-400 py-12 text-sm">Sin registros que coincidan</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {columns.map(c => <th key={c.key} className="text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider px-5 py-3">{c.label}</th>)}
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50/50">
                    {columns.map(c => (
                      <td key={c.key} className="px-5 py-3 text-slate-700 font-medium">
                        {c.render ? c.render(item[c.key]) : item[c.key] || '—'}
                      </td>
                    ))}
                    <td className="px-5 py-3">
                      {confirmDel === item.id ? (
                        <div className="flex items-center gap-2 justify-end">
                          <button onClick={() => { onDelete(item.id); setConfirmDel(null); }} className="text-xs bg-red-600 text-white font-bold px-3 py-1.5 rounded-lg hover:bg-red-700">Confirmar</button>
                          <button onClick={() => setConfirmDel(null)} className="text-xs bg-slate-100 text-slate-600 font-bold px-3 py-1.5 rounded-lg">Cancelar</button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 justify-end">
                          <button onClick={() => setEditItem(item)} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg"><Pencil size={13} /></button>
                          <button onClick={() => setConfirmDel(item.id)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={13} /></button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};

// ── Modal genérico ────────────────────────────────────────────────────────────
const SimpleModal = ({ title, fields, initial = {}, onSave, onClose }) => {
  const [data, setData] = useState(() => Object.fromEntries(fields.map(f => [f.key, initial[f.key] ?? ''])));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [openSuggestions, setOpenSuggestions] = useState({});
  const set = (k, v) => setData(d => ({ ...d, [k]: v }));

  const handleSubmit = async () => {
    setErr('');
    setSaving(true);
    try {
      await onSave(data);
    } catch (e) {
      setErr(e?.message || 'Error al guardar cambios.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md z-10 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 flex-shrink-0">
          <h3 className="font-extrabold text-slate-800">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100"><X size={16} /></button>
        </div>
        <div className="px-6 py-5 space-y-4 overflow-y-auto">
          {err && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-100 text-red-600 rounded-xl px-3 py-2 text-xs font-semibold">
              <AlertCircle size={13} className="flex-shrink-0" />
              <span>{err}</span>
            </div>
          )}
          {fields.map(f => (
            <Field key={f.key} label={f.label}>
              {f.type === 'select' ? (
                <select className={inputCls} value={data[f.key]} onChange={e => set(f.key, e.target.value)}>
                  {f.options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              ) : f.suggestions?.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <input type={f.type || 'text'} className={inputCls}
                      value={data[f.key]} onChange={e => set(f.key, e.target.value)} placeholder={f.placeholder || ''} />
                    <button
                      type="button"
                      onClick={() => setOpenSuggestions(p => ({ ...p, [f.key]: !p[f.key] }))}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border whitespace-nowrap transition-all flex-shrink-0 ${
                        openSuggestions[f.key]
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-400 hover:text-blue-600'
                      }`}
                    >
                      {openSuggestions[f.key] ? 'Ocultar' : `Existentes (${f.suggestions.length})`}
                    </button>
                  </div>
                  {openSuggestions[f.key] && (
                    <div className="flex flex-wrap gap-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl max-h-36 overflow-y-auto">
                      {f.suggestions.map(opt => {
                        const active = String(data[f.key] || '').trim().toLowerCase() === opt.toLowerCase();
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              set(f.key, opt);
                              setOpenSuggestions(p => ({ ...p, [f.key]: false }));
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                              active
                                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-blue-400 hover:text-blue-600'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <input type={f.type || 'text'} className={inputCls}
                  value={data[f.key]} onChange={e => set(f.key, e.target.value)} placeholder={f.placeholder || ''} />
              )}
            </Field>
          ))}
        </div>
        <div className="px-6 pb-6 flex gap-3 justify-end border-t border-slate-100 pt-4 flex-shrink-0">
          <button onClick={onClose} disabled={saving} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50 disabled:opacity-50">Cancelar</button>
          <button onClick={handleSubmit} disabled={saving} className="flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-60">
            {saving && <Loader2 size={13} className="animate-spin" />}
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Modal detalle cotización ───────────────────────────────────────────────────
const DetalleCotizacionModal = ({ cot, onClose }) => {
  const totalDias   = calcTotalDias(cot.horas || 0, cot.dias || 0, cot.semanas || 0, cot.meses || 0);
  const totalTiempo = Object.values(COSTOS_TIEMPO).reduce(
    (s, c) => s + c.hr * (cot.horas || 0) + c.dia * (cot.dias || 0) + c.semana * (cot.semanas || 0) + c.mes * (cot.meses || 0), 0
  );
  const totalHer = (cot.herramientas || []).reduce((s, h) => s + (h.precio_renta_diaria || 0) * (1 + (h.margen || 0) / 100) * h.cantidad * totalDias, 0);
  const totalM2Det = (cot.metros_cuadrados || 0) * (cot.precio_m2 || 0);

  return (
    <div className="fixed inset-0 z-[500] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl z-10 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 flex-shrink-0">
          <div>
            <h3 className="font-extrabold text-slate-800">Cotización</h3>
            <p className="text-sm text-slate-400">{fmtDate(cot.created_at)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => generateCotizacionPDF(cot)}
              className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-bold transition-colors"
              title="Descargar PDF"
            >
              <Download size={14} /> PDF
            </button>
            <button
              onClick={() => generateCotizacionWord(cot)}
              className="flex items-center gap-2 px-3 py-1.5 bg-green-50 text-green-600 hover:bg-green-100 rounded-lg text-xs font-bold transition-colors"
              title="Descargar Word (Editable)"
            >
              <FileText size={14} /> Word
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Cliente</p>
              <p className="font-bold text-slate-800">{cot.clientes?.nombre || '—'}</p>
              {cot.clientes?.empresa && <p className="text-xs text-slate-500">{cot.clientes.empresa}</p>}
            </div>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Estado</p>
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${ESTADO_MAP[cot.estado]?.cls || ''}`}>
                {ESTADO_MAP[cot.estado]?.label || cot.estado}
              </span>
            </div>
          </div>

          {cot.descripcion && (
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Descripción</p>
              <p className="text-sm text-slate-700">{cot.descripcion}</p>
            </div>
          )}

          {(cot.articulos || []).length > 0 && (
            <div className="space-y-4">
              {Object.entries(
                (cot.articulos || []).reduce((acc, a) => {
                  const cat = a.categoria || 'Artículos Varios';
                  if (!acc[cat]) acc[cat] = [];
                  acc[cat].push(a);
                  return acc;
                }, {})
              ).map(([categoria, items]) => (
                <div key={categoria}>
                  <p className="text-[10px] font-bold text-blue-500 uppercase tracking-wider mb-2 border-b border-blue-50 pb-1">
                    {categoria}
                  </p>
                  <div className="space-y-1">
                    {items.map((a, i) => {
                      const margen = a.margen || 0;
                      const precioFinal = a.precio * (1 + margen / 100);
                      return (
                        <div key={i} className="flex justify-between text-sm bg-slate-50 rounded-lg px-3 py-2">
                          <span className="text-slate-700">
                            {a.codigo && <span className="font-mono text-[10px] bg-slate-200 px-1 rounded mr-1.5">{a.codigo}</span>}
                            {a.nombre} × {a.cantidad}
                            {margen > 0 && (
                              <span className="ml-1.5 text-xs text-emerald-500 font-bold">+{margen}%</span>
                            )}
                          </span>
                          <span className="font-bold text-slate-800">{fmt(precioFinal * a.cantidad)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {(cot.herramientas || []).length > 0 && (
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Herramientas</p>
              <div className="space-y-1">
                {cot.herramientas.map((h, i) => {
                  const margen = h.margen || 0;
                  const rentaFinal = (h.precio_renta_diaria || 0) * (1 + margen / 100);
                  return (
                    <div key={i} className="flex justify-between text-sm bg-slate-50 rounded-lg px-3 py-2">
                      <span className="text-slate-700">
                        {h.nombre} × {h.cantidad} × {totalDias.toFixed(1)}d
                        {margen > 0 && (
                          <span className="ml-1.5 text-xs text-amber-500 font-bold">+{margen}%</span>
                        )}
                      </span>
                      <span className="font-bold text-slate-800">{fmt(rentaFinal * h.cantidad * totalDias)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(cot.empleados || []).length > 0 && (
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Empleados asignados</p>
              <div className="flex flex-wrap gap-2">
                {cot.empleados.map((e, i) => (
                  <span key={i} className="text-xs bg-green-100 text-green-700 font-bold px-3 py-1 rounded-full">{e.nombre}</span>
                ))}
              </div>
            </div>
          )}

          <div className="bg-slate-50 rounded-xl p-4 space-y-1.5">
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Tiempo</p>
            {[['Horas', cot.horas], ['Días', cot.dias], ['Semanas', cot.semanas], ['Meses', cot.meses]].filter(([, v]) => v > 0).map(([l, v]) => (
              <div key={l} className="flex justify-between text-sm text-slate-600"><span>{l}: {v}</span></div>
            ))}
            <div className="flex justify-between text-sm font-bold text-slate-700 pt-1 border-t border-slate-200">
              <span>Total equivalente</span><span>{totalDias.toFixed(1)} días</span>
            </div>
          </div>

          {(cot.metros_cuadrados > 0 || cot.precio_m2 > 0) && (
            <div className="bg-green-50 rounded-xl p-4 border border-green-100">
              <p className="text-[10px] font-bold text-green-500 uppercase tracking-wider mb-2">Metros cuadrados</p>
              <div className="flex justify-between text-sm text-green-800">
                <span>{fmt(cot.precio_m2 || 0)} / m² × {(cot.metros_cuadrados || 0).toLocaleString('es-MX')} m²</span>
                <span className="font-black">{fmt(totalM2Det)}</span>
              </div>
            </div>
          )}

          <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-xl p-4 text-white space-y-1.5">
            {[
              { l: 'Artículos',    v: cot.totales?.articulos    || 0 },
              { l: 'Herramientas', v: totalHer },
              { l: 'Tiempo',       v: cot.totales?.tiempo       || totalTiempo },
              { l: 'M²',          v: cot.totales?.m2            || totalM2Det },
            ].filter(({ v }) => v > 0).map(({ l, v }) => (
              <div key={l} className="flex justify-between text-sm text-blue-100">
                <span>{l}</span><span className="font-bold text-white">{fmt(v)}</span>
              </div>
            ))}
            <div className="flex justify-between font-black text-lg border-t border-blue-500 pt-2 mt-1">
              <span>Total</span><span>{fmt(cot.total)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ── Formulario nueva/editar cotización ────────────────────────────────────────
const CotizacionForm = ({
  clientes, catalogoArticulos, catalogoHerramientas, trabajadores,
  initial = null, isEdit = false, onSave, onCancel, onSaveDraft
}) => {
  // ── State ──
  const [clienteId,    setClienteId]    = useState(initial?.cliente_id    || '');
  const [descripcion,  setDescripcion]  = useState(initial?.descripcion   || '');
  const [articulos,    setArticulos]    = useState(() => (initial?.articulos    || []).map(a => ({ ...a, _id: a._id || uid(), margen: a.margen || 0 })));
  const [herramientas, setHerramientas] = useState(() => (initial?.herramientas || []).map(h => ({ ...h, _id: h._id || uid(), margen: h.margen || 0 })));
  const [empleados,    setEmpleados]    = useState(initial?.empleados     || []);
  const [horas,   setHoras]   = useState(initial?.horas   || 0);
  const [dias,    setDias]    = useState(initial?.dias    || 0);
  const [semanas, setSemanas] = useState(initial?.semanas || 0);
  const [meses,   setMeses]   = useState(initial?.meses   || 0);
  const [metrosCuadrados, setMetrosCuadrados] = useState(initial?.metros_cuadrados || 0);
  const [precioM2,        setPrecioM2]        = useState(initial?.precio_m2        || 0);
  const [porcentajeTiempo, setPorcentajeTiempo] = useState(initial?.porcentaje_tiempo ?? '');
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState('');
  const [selArt,  setSelArt]  = useState('');
  const [selHer,  setSelHer]  = useState('');
  const [selEmp,  setSelEmp]  = useState('');
  const [searchArt, setSearchArt] = useState('');
  const [searchHer, setSearchHer] = useState('');
  const [filterCat, setFilterCat] = useState('todos');
  const [showArtList, setShowArtList] = useState(false);
  const [showHerList, setShowHerList] = useState(false);
  const [openSections, setOpenSections] = useState({
    basica: true,
    articulos: true,
    herramientas: (initial?.herramientas?.length || 0) > 0,
    personal: (initial?.empleados?.length || 0) > 0,
    tiempo: (initial?.horas || 0) + (initial?.dias || 0) + (initial?.semanas || 0) + (initial?.meses || 0) > 0,
    m2: (initial?.metros_cuadrados || 0) > 0 || (initial?.precio_m2 || 0) > 0,
  });

  const toggleSection = (key) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const allExpanded = Object.values(openSections).every(Boolean);
  const toggleAllSections = () => {
    const next = !allExpanded;
    setOpenSections({ basica: true, articulos: next, herramientas: next, personal: next, tiempo: next, m2: next });
  };

  const isDraft = initial?.isDraft || false;

  // Sincronizar campos cuando cambia el borrador o cotización a editar
  useEffect(() => {
    setClienteId(initial?.cliente_id || '');
    setDescripcion(initial?.descripcion || '');
    setArticulos((initial?.articulos || []).map(a => ({ ...a, _id: a._id || uid(), margen: a.margen || 0 })));
    setHerramientas((initial?.herramientas || []).map(h => ({ ...h, _id: h._id || uid(), margen: h.margen || 0 })));
    setEmpleados(initial?.empleados || []);
    setHoras(initial?.horas || 0);
    setDias(initial?.dias || 0);
    setSemanas(initial?.semanas || 0);
    setMeses(initial?.meses || 0);
    setMetrosCuadrados(initial?.metros_cuadrados || 0);
    setPrecioM2(initial?.precio_m2 || 0);
    setPorcentajeTiempo(initial?.porcentaje_tiempo ?? '');
  }, [initial]);

  // ── Totals ──
  const totalDias         = calcTotalDias(horas, dias, semanas, meses);
  const totalArticulos    = articulos.reduce((s, a) => s + a.precio * (1 + (a.margen || 0) / 100) * a.cantidad, 0);
  const totalHerramientas = herramientas.reduce((s, h) => s + (h.precio_renta_diaria || 0) * (1 + (h.margen || 0) / 100) * h.cantidad * totalDias, 0);
  const totalTiempoBase   = Object.values(COSTOS_TIEMPO).reduce(
    (s, c) => s + c.hr * horas + c.dia * dias + c.semana * semanas + c.mes * meses, 0
  );
  const pct = parseFloat(porcentajeTiempo) || 0;
  const totalTiempo = totalTiempoBase * (1 + pct / 100);
  const totalM2  = (parseFloat(metrosCuadrados) || 0) * (parseFloat(precioM2) || 0);
  const total = totalArticulos + totalHerramientas + totalTiempo + totalM2;

  // ── Filtered catalogs ──
  const filteredArticulos = catalogoArticulos.filter(a => {
    const matchesSearch = (a.nombre || '').toLowerCase().includes(searchArt.toLowerCase()) ||
                          (a.codigo || '').toLowerCase().includes(searchArt.toLowerCase()) ||
                          (a.categoria || '').toLowerCase().includes(searchArt.toLowerCase());
    const matchesCat = filterCat === 'todos' || a.categoria === filterCat;
    return matchesSearch && matchesCat;
  });

  const materialCategories = [...new Set(catalogoArticulos.map(a => a.categoria))].filter(Boolean).sort();

  const filteredHerramientas = catalogoHerramientas.filter(h =>
    (h.nombre || '').toLowerCase().includes(searchHer.toLowerCase())
  );

  // ── Add items ──
  const addArticuloById = (id) => {
    const cat = catalogoArticulos.find(a => a.id === id);
    if (!cat) return;
    if (articulos.find(a => a.catalogo_id === cat.id)) {
      setArticulos(p => p.map(a => a.catalogo_id === cat.id ? { ...a, cantidad: a.cantidad + 1 } : a));
    } else {
      setArticulos(p => [...p, {
        _id: uid(),
        catalogo_id: cat.id,
        nombre: cat.nombre,
        precio: cat.precio,
        cantidad: 1,
        margen: 0,
        categoria: cat.categoria || 'Artículos Varios',
        codigo: cat.codigo || null
      }]);
    }
    setSelArt('');
    setSearchArt('');
  };

  const addArticulo = () => addArticuloById(selArt || (filteredArticulos.length === 1 ? filteredArticulos[0].id : ''));

  const addHerramientaById = (id) => {
    const cat = catalogoHerramientas.find(h => h.id === id);
    if (!cat) return;
    if (herramientas.find(h => h.catalogo_id === cat.id)) {
      setHerramientas(p => p.map(h => h.catalogo_id === cat.id ? { ...h, cantidad: h.cantidad + 1 } : h));
    } else {
      setHerramientas(p => [...p, { _id: uid(), catalogo_id: cat.id, nombre: cat.nombre, precio_renta_diaria: cat.precio_renta_diaria, unidad: cat.unidad || 'pza', cantidad: 1, margen: 0 }]);
    }
    setSelHer('');
    setSearchHer('');
  };

  const addHerramienta = () => addHerramientaById(selHer || (filteredHerramientas.length === 1 ? filteredHerramientas[0].id : ''));

  const addEmpleado = () => {
    const emp = trabajadores.find(u => String(u.id) === selEmp);
    if (!emp || empleados.find(e => e.id === emp.id)) return;
    setEmpleados(p => [...p, { id: emp.id, nombre: emp.name }]);
    setSelEmp('');
  };

  const groupedArticulos = articulos.reduce((acc, a) => {
    const cat = a.categoria || 'Artículos Varios';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(a);
    return acc;
  }, {});

  // ── Save ──
  const handleSave = async () => {
    if (!clienteId) { setError('Selecciona un cliente.'); return; }
    setSaving(true); setError('');
    try {
      const clienteNombre = clientes.find(c => c.id === clienteId)?.nombre || 'Cliente';
      const payload = {
        cliente_id:   clienteId,
        descripcion,
        articulos:    articulos.map(({ _id, ...rest }) => rest),
        herramientas: herramientas.map(({ _id, ...rest }) => rest),
        empleados,
        horas, dias, semanas, meses,
        metros_cuadrados: parseFloat(metrosCuadrados) || 0,
        precio_m2:        parseFloat(precioM2)        || 0,
        porcentaje_tiempo: pct || 0,
        totales: { articulos: totalArticulos, herramientas: totalHerramientas, tiempo: totalTiempo, m2: totalM2, porcentaje_tiempo: pct },
        total,
      };
      await onSave(payload);
      if (!isEdit && !isDraft && empleados.length > 0) {
        for (const emp of empleados) {
          try {
            await apiCreateTarea(null, {
              titulo:       `Cotización: ${clienteNombre}`,
              descripcion:  descripcion || `Trabajo asignado desde cotización para ${clienteNombre}`,
              prioridad:    'media',
              estado:       'pendiente',
              grupo:        'General',
              asignado_a:   emp.nombre,
              fecha_limite: null,
            });
          } catch { /* no bloquear si falla ticket */ }
        }
      }
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  const handleSaveDraftBtn = () => {
    onSaveDraft({
      id: initial?.id,
      isDraft: true,
      cliente_id: clienteId,
      descripcion: descripcion || '',
      articulos,
      herramientas,
      empleados,
      horas,
      dias,
      semanas,
      meses,
      metros_cuadrados: parseFloat(metrosCuadrados) || 0,
      precio_m2:        parseFloat(precioM2)        || 0,
      porcentaje_tiempo: porcentajeTiempo ?? '',
      totales: { articulos: totalArticulos, herramientas: totalHerramientas, tiempo: totalTiempo, m2: totalM2, porcentaje_tiempo: pct },
      total,
    });
  };


  const selectedCliente = clientes.find(c => String(c.id) === String(clienteId));
  const breakdownItems = [
    { key: 'articulos',    label: 'Artículos',    value: totalArticulos,    color: 'text-blue-600',   bar: 'bg-blue-500',    icon: <Package size={13} /> },
    { key: 'herramientas', label: 'Herramientas', value: totalHerramientas, color: 'text-amber-600',  bar: 'bg-amber-500',   icon: <Wrench size={13} />  },
    { key: 'tiempo',       label: 'Tiempo',       value: totalTiempo,       color: 'text-violet-600', bar: 'bg-violet-500',  icon: <Clock size={13} />   },
    { key: 'm2',           label: 'M²',           value: totalM2,           color: 'text-emerald-600',bar: 'bg-emerald-500', icon: <Ruler size={13} />   },
  ];
  const canAddArt = !!(selArt || filteredArticulos.length === 1);
  const canAddHer = !!(selHer || filteredHerramientas.length === 1);

  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:gap-5 items-stretch lg:items-start">

      {/* ── LEFT COLUMN: form sections ── */}
      <div className="flex-1 min-w-0 space-y-3.5">
        {error && <ErrorMsg msg={error} />}

        {/* Barra compacta de control rápido de secciones */}
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Completa solo las secciones que necesites
          </p>
          <button
            type="button"
            onClick={toggleAllSections}
            className="text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:bg-blue-50 px-2.5 py-1 rounded-lg transition-colors whitespace-nowrap"
          >
            {allExpanded ? 'Contraer secciones' : 'Expandir todo'}
          </button>
        </div>

        {/* ── 1. Basic Info ── */}
        <SectionCard
          step={1}
          icon={<FileText size={16} />}
          title={isEdit && !isDraft ? 'Editar Cotización' : isDraft ? 'Continuar Borrador' : 'Cliente y Proyecto'}
          subtitle={selectedCliente ? `${selectedCliente.nombre}${selectedCliente.empresa ? ` · ${selectedCliente.empresa}` : ''}` : 'Obligatorio seleccionar cliente'}
          accent="slate"
          summaryText={selectedCliente ? 'Listo ✓' : null}
          open={openSections.basica}
          onToggle={() => toggleSection('basica')}
          delay={0}
        >
          <div className="grid grid-cols-1 gap-3.5">
            <Field label="Cliente *">
              <select className={inputCls} value={clienteId} onChange={e => setClienteId(e.target.value)}>
                <option value="">— Selecciona un cliente —</option>
                {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}{c.empresa ? ` — ${c.empresa}` : ''}</option>)}
              </select>
            </Field>
            <Field label="Descripción del proyecto">
              <textarea
                className={inputCls + ' resize-none'}
                rows={2}
                value={descripcion}
                onChange={e => setDescripcion(e.target.value)}
                placeholder="Describe brevemente el trabajo a realizar…"
              />
            </Field>
          </div>
        </SectionCard>

        {/* ── 2. Artículos ── */}
        <SectionCard
          step={2}
          icon={<Package size={16} />}
          title="Artículos y Materiales"
          subtitle="Busca, filtra por categoría y presiona Enter para agregar rápido"
          accent="blue"
          badge={articulos.length > 0 ? articulos.length : null}
          summaryText={totalArticulos > 0 ? fmt(totalArticulos) : null}
          open={openSections.articulos}
          onToggle={() => toggleSection('articulos')}
          delay={45}
        >
          {/* Category filter chips sin scrollbar feo */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 mb-3 no-scrollbar chips-fade-x pr-6">
            <button
              type="button"
              onClick={() => { setFilterCat('todos'); setShowArtList(false); }}
              className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition-all active:scale-95 ${
                filterCat === 'todos'
                  ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              Todos ({catalogoArticulos.length})
            </button>
            {materialCategories.map(cat => (
              <button
                type="button"
                key={cat}
                onClick={() => { setFilterCat(cat); setShowArtList(true); }}
                className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition-all active:scale-95 ${
                  filterCat === cat
                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Buscador + lista desplegable acotada al ancho de la tarjeta (1 clic para agregar) */}
          <div className="space-y-2 mb-3.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 min-w-0">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar artículo por nombre, código o categoría..."
                  className={inputCls + ' pl-9 pr-8'}
                  value={searchArt}
                  onFocus={() => setShowArtList(true)}
                  onChange={e => { setSearchArt(e.target.value); setShowArtList(true); }}
                  onKeyDown={e => {
                    if (e.key === 'Escape') setShowArtList(false);
                    if (e.key === 'Enter' && filteredArticulos.length === 1) {
                      e.preventDefault();
                      addArticuloById(filteredArticulos[0].id);
                    }
                  }}
                />
                {searchArt && (
                  <button
                    type="button"
                    onClick={() => setSearchArt('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                    aria-label="Limpiar búsqueda"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowArtList(v => !v)}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap flex-shrink-0 active:scale-95 ${
                  showArtList
                    ? 'bg-blue-50 border-blue-200 text-blue-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{showArtList ? 'Ocultar' : `Ver (${filteredArticulos.length})`}</span>
                <ChevronDown size={14} className={`transition-transform duration-200 ${showArtList ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {showArtList && (
              <div className="w-full max-w-full rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden cot-row-in">
                <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between gap-2 text-[10.5px] font-bold text-slate-500">
                  <span className="truncate">
                    {filteredArticulos.length} artículo{filteredArticulos.length !== 1 ? 's' : ''}
                    {filterCat !== 'todos' ? ` en ${filterCat}` : ''} · clic para agregar
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowArtList(false)}
                    className="text-slate-400 hover:text-slate-700 flex-shrink-0"
                  >
                    Cerrar
                  </button>
                </div>
                {filteredArticulos.length === 0 ? (
                  <p className="py-6 px-3 text-center text-xs text-slate-400">
                    No se encontraron artículos con ese filtro.
                  </p>
                ) : (
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                    {filteredArticulos.map(a => {
                      const inCart = articulos.find(x => x.catalogo_id === a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => addArticuloById(a.id)}
                          className="w-full px-3 py-2.5 flex items-center gap-2.5 text-left hover:bg-blue-50/60 transition-colors group"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-800 leading-snug line-clamp-2 break-words group-hover:text-blue-700">
                              {a.nombre}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                              {a.codigo && (
                                <span className="text-[9.5px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded uppercase">
                                  {a.codigo}
                                </span>
                              )}
                              {a.categoria && (
                                <span className="text-[9.5px] font-bold bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded">
                                  {a.categoria}
                                </span>
                              )}
                              {inCart && (
                                <span className="text-[9.5px] font-black bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-full">
                                  En lista ×{inCart.cantidad}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <div className="text-right">
                              <p className="text-xs font-black text-slate-800 tabular-nums whitespace-nowrap">{fmt(a.precio)}</p>
                              <p className="text-[10px] text-slate-400 whitespace-nowrap">/{a.unidad || 'pza'}</p>
                            </div>
                            <span className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-sm group-hover:bg-blue-700 transition-transform group-active:scale-95">
                              <Plus size={14} />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Added articles */}
          {articulos.length > 0 ? (
            <div className="space-y-3">
              {Object.entries(groupedArticulos).map(([categoria, items]) => (
                <div key={categoria}>
                  <p className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                    {categoria}
                  </p>
                  <div className="space-y-2">
                    {items.map(a => {
                      const precioConMargen = a.precio * (1 + (a.margen || 0) / 100);
                      return (
                        <div key={a._id} className="bg-slate-50/90 hover:bg-blue-50/30 rounded-xl px-3.5 py-3 border border-slate-200/70 transition-colors cot-row-in">
                          <div className="flex items-start justify-between gap-2.5 flex-wrap sm:flex-nowrap">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 mb-0.5 min-w-0">
                                {a.codigo && (
                                  <span className="text-[10px] font-mono bg-white border border-slate-200 text-slate-600 px-1.5 py-0.5 rounded uppercase flex-shrink-0">
                                    {a.codigo}
                                  </span>
                                )}
                                <p className="text-sm font-bold text-slate-800 truncate">{a.nombre}</p>
                              </div>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {fmt(a.precio)}
                                {a.margen > 0 && <span className="text-emerald-600 font-bold"> +{a.margen}% → {fmt(precioConMargen)}</span>}
                                {' '}× {a.cantidad} = <span className="font-black text-slate-800">{fmt(precioConMargen * a.cantidad)}</span>
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <div className="inline-flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => setArticulos(p => p.map(i => i._id === a._id ? { ...i, cantidad: Math.max(1, i.cantidad - 1) } : i))}
                                  className="w-7 h-7 flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                                  aria-label="Disminuir cantidad"
                                >
                                  <Minus size={12} />
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  value={a.cantidad}
                                  onChange={e => setArticulos(p => p.map(i => i._id === a._id ? { ...i, cantidad: Math.max(1, +e.target.value || 1) } : i))}
                                  className="w-10 text-center text-xs font-black text-slate-800 py-1 focus:outline-none tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={() => setArticulos(p => p.map(i => i._id === a._id ? { ...i, cantidad: i.cantidad + 1 } : i))}
                                  className="w-7 h-7 flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                                  aria-label="Aumentar cantidad"
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => setArticulos(p => p.filter(i => i._id !== a._id))}
                                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                title="Quitar artículo"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                          {/* Margin buttons */}
                          <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-0.5">
                              <Percent size={9} /> Margen:
                            </span>
                            {[5, 10, 15].map(pctVal => (
                              <button
                                type="button"
                                key={pctVal}
                                onClick={() => setArticulos(p => p.map(i => i._id === a._id ? { ...i, margen: i.margen === pctVal ? 0 : pctVal } : i))}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all active:scale-95 ${
                                  a.margen === pctVal
                                    ? 'bg-emerald-500 text-white shadow-sm'
                                    : 'bg-white border border-slate-200 text-slate-500 hover:border-emerald-300 hover:text-emerald-600'
                                }`}
                              >+{pctVal}%</button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="flex justify-end pt-1">
                <span className="text-xs font-black text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-100 tabular-nums">
                  Subtotal artículos: {fmt(totalArticulos)}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-center py-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/40">
              <Package size={22} className="mx-auto text-slate-300 mb-1.5" />
              <p className="text-slate-400 text-xs font-medium">Aún no agregas artículos</p>
            </div>
          )}
        </SectionCard>

        {/* ── 3. Herramientas ── */}
        <SectionCard
          step={3}
          icon={<Wrench size={16} />}
          title="Herramientas / Equipo"
          subtitle={totalDias > 0 ? `Renta calculada por ${totalDias.toFixed(1)} días equiv.` : 'Opcional · se cobra según el tiempo de trabajo'}
          accent="amber"
          badge={herramientas.length > 0 ? herramientas.length : null}
          summaryText={totalHerramientas > 0 ? fmt(totalHerramientas) : null}
          open={openSections.herramientas}
          onToggle={() => toggleSection('herramientas')}
          delay={80}
        >
          {totalDias > 0 && (
            <div className="flex items-center gap-1.5 mb-3 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
              <Clock size={13} /> Renta por {totalDias.toFixed(1)} días equivalentes
            </div>
          )}
          {/* Buscador + lista desplegable acotada para herramientas (1 clic para agregar) */}
          <div className="space-y-2 mb-3.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 min-w-0">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar herramienta por nombre..."
                  className={inputCls + ' pl-9 pr-8'}
                  value={searchHer}
                  onFocus={() => setShowHerList(true)}
                  onChange={e => { setSearchHer(e.target.value); setShowHerList(true); }}
                  onKeyDown={e => {
                    if (e.key === 'Escape') setShowHerList(false);
                    if (e.key === 'Enter' && filteredHerramientas.length === 1) {
                      e.preventDefault();
                      addHerramientaById(filteredHerramientas[0].id);
                    }
                  }}
                />
                {searchHer && (
                  <button
                    type="button"
                    onClick={() => setSearchHer('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                    aria-label="Limpiar búsqueda"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowHerList(v => !v)}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all whitespace-nowrap flex-shrink-0 active:scale-95 ${
                  showHerList
                    ? 'bg-amber-50 border-amber-200 text-amber-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{showHerList ? 'Ocultar' : `Ver (${filteredHerramientas.length})`}</span>
                <ChevronDown size={14} className={`transition-transform duration-200 ${showHerList ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {showHerList && (
              <div className="w-full max-w-full rounded-xl border border-amber-200/80 bg-white shadow-sm overflow-hidden cot-row-in">
                <div className="px-3 py-1.5 bg-amber-50/60 border-b border-amber-100 flex items-center justify-between gap-2 text-[10.5px] font-bold text-amber-700">
                  <span className="truncate">
                    {filteredHerramientas.length} herramienta{filteredHerramientas.length !== 1 ? 's' : ''} · clic para agregar
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowHerList(false)}
                    className="text-amber-600/70 hover:text-amber-900 flex-shrink-0"
                  >
                    Cerrar
                  </button>
                </div>
                {filteredHerramientas.length === 0 ? (
                  <p className="py-5 px-3 text-center text-xs text-slate-400">
                    No se encontraron herramientas.
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                    {filteredHerramientas.map(h => {
                      const inCart = herramientas.find(x => x.catalogo_id === h.id);
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => addHerramientaById(h.id)}
                          className="w-full px-3 py-2.5 flex items-center gap-2.5 text-left hover:bg-amber-50/60 transition-colors group"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-slate-800 leading-snug line-clamp-2 break-words group-hover:text-amber-700">
                              {h.nombre}
                            </p>
                            {inCart && (
                              <span className="inline-block mt-1 text-[9.5px] font-black bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full">
                                En lista ×{inCart.cantidad}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <div className="text-right">
                              <p className="text-xs font-black text-slate-800 tabular-nums whitespace-nowrap">{fmt(h.precio_renta_diaria)}</p>
                              <p className="text-[10px] text-slate-400 whitespace-nowrap">/día · {h.unidad || 'pza'}</p>
                            </div>
                            <span className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shadow-sm group-hover:bg-amber-600 transition-transform group-active:scale-95">
                              <Plus size={14} />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
          {herramientas.length > 0 ? (
            <div className="space-y-2">
              {herramientas.map(h => {
                const rentaConMargen = (h.precio_renta_diaria || 0) * (1 + (h.margen || 0) / 100);
                return (
                  <div key={h._id} className="bg-amber-50/55 rounded-xl px-3.5 py-3 border border-amber-200/60 cot-row-in">
                    <div className="flex items-start justify-between gap-2.5 flex-wrap sm:flex-nowrap">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-slate-800 truncate">{h.nombre}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {fmt(h.precio_renta_diaria)}/día
                          {h.margen > 0 && <span className="text-amber-600 font-bold"> +{h.margen}% → {fmt(rentaConMargen)}/día</span>}
                          {' '}× {h.cantidad} × {totalDias.toFixed(1)}d = <span className="font-black text-slate-800">{fmt(rentaConMargen * h.cantidad * totalDias)}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <div className="inline-flex items-center bg-white border border-amber-200 rounded-lg overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setHerramientas(p => p.map(i => i._id === h._id ? { ...i, cantidad: Math.max(1, i.cantidad - 1) } : i))}
                            className="w-7 h-7 flex items-center justify-center text-slate-500 hover:bg-amber-50 transition-colors"
                            aria-label="Disminuir cantidad"
                          >
                            <Minus size={12} />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={h.cantidad}
                            onChange={e => setHerramientas(p => p.map(i => i._id === h._id ? { ...i, cantidad: Math.max(1, +e.target.value || 1) } : i))}
                            className="w-10 text-center text-xs font-black text-slate-800 py-1 focus:outline-none tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => setHerramientas(p => p.map(i => i._id === h._id ? { ...i, cantidad: i.cantidad + 1 } : i))}
                            className="w-7 h-7 flex items-center justify-center text-slate-500 hover:bg-amber-50 transition-colors"
                            aria-label="Aumentar cantidad"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setHerramientas(p => p.filter(i => i._id !== h._id))}
                          className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          title="Quitar herramienta"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-0.5">
                        <Percent size={9} /> Margen:
                      </span>
                      {[5, 10, 15].map(pctVal => (
                        <button
                          type="button"
                          key={pctVal}
                          onClick={() => setHerramientas(p => p.map(i => i._id === h._id ? { ...i, margen: i.margen === pctVal ? 0 : pctVal } : i))}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-all active:scale-95 ${
                            h.margen === pctVal
                              ? 'bg-amber-500 text-white shadow-sm'
                              : 'bg-white border border-slate-200 text-slate-500 hover:border-amber-300 hover:text-amber-600'
                          }`}
                        >+{pctVal}%</button>
                      ))}
                    </div>
                  </div>
                );
              })}
              <div className="flex justify-end pt-1">
                <span className="text-xs font-black text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-100 tabular-nums">
                  Subtotal herramientas: {fmt(totalHerramientas)}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-center py-5 rounded-xl border border-dashed border-slate-200 bg-slate-50/40">
              <Wrench size={20} className="mx-auto text-slate-300 mb-1" />
              <p className="text-slate-400 text-xs font-medium">Ninguna herramienta agregada</p>
            </div>
          )}
        </SectionCard>

        {/* ── 4. Empleados ── */}
        <SectionCard
          step={4}
          icon={<Users size={16} />}
          title="Personal Asignado"
          subtitle="Al guardar se asignarán tareas automáticamente"
          accent="green"
          badge={empleados.length > 0 ? empleados.length : null}
          summaryText={empleados.length > 0 ? `${empleados.length} persona${empleados.length > 1 ? 's' : ''}` : null}
          open={openSections.personal}
          onToggle={() => toggleSection('personal')}
          delay={115}
        >
          {!isEdit && empleados.length > 0 && (
            <div className="flex items-center gap-1.5 mb-3 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 cot-row-in">
              <ClipboardList size={13} /> Se crearán {empleados.length} tarea{empleados.length > 1 ? 's' : ''} automáticamente
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2 mb-3">
            <select className={inputCls + ' min-w-0 flex-1'} value={selEmp} onChange={e => setSelEmp(e.target.value)}>
              <option value="">— Selecciona un trabajador —</option>
              {trabajadores.filter(u => !empleados.find(e => e.id === u.id)).map(u => (
                <option key={u.id} value={String(u.id)}>{u.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={addEmpleado}
              disabled={!selEmp}
              className="flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed flex-shrink-0 transition-all active:scale-95 shadow-sm disabled:shadow-none"
            >
              <Plus size={15} /> Agregar
            </button>
          </div>
          {empleados.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {empleados.map(e => (
                <span key={e.id} className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 text-xs font-bold px-3 py-1.5 rounded-full border border-emerald-200 cot-row-in">
                  {e.nombre}
                  <button
                    type="button"
                    onClick={() => setEmpleados(p => p.filter(i => i.id !== e.id))}
                    className="text-emerald-600 hover:text-red-500 transition-colors"
                    aria-label={`Quitar ${e.nombre}`}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-center text-slate-400 text-xs font-medium py-3">Sin personal asignado</p>
          )}
        </SectionCard>

        {/* ── 5. Tiempo de Trabajo ── */}
        <SectionCard
          step={5}
          icon={<Clock size={16} />}
          title="Tiempo de Trabajo"
          subtitle="Calcula costos operativos fijos según la duración"
          accent="violet"
          summaryText={totalTiempo > 0 ? fmt(totalTiempo) : (totalDias > 0 ? `${totalDias.toFixed(1)}d` : null)}
          open={openSections.tiempo}
          onToggle={() => toggleSection('tiempo')}
          delay={150}
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3.5">
            {[
              { label: 'Horas',   value: horas,   set: setHoras,   key: 'hr'     },
              { label: 'Días',    value: dias,    set: setDias,    key: 'dia'    },
              { label: 'Semanas', value: semanas, set: setSemanas, key: 'semana' },
              { label: 'Meses',   value: meses,   set: setMeses,   key: 'mes'    },
            ].map(({ label, value, set, key }) => {
              const sub = Object.values(COSTOS_TIEMPO).reduce((s, c) => s + c[key] * value, 0);
              return (
                <div key={label} className="flex flex-col items-center bg-slate-50 rounded-xl p-2.5 border border-slate-200/70 focus-within:border-violet-400 focus-within:ring-2 focus-within:ring-violet-100 transition-all min-w-0">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1.5">{label}</p>
                  <input
                    type="number"
                    min="0"
                    value={value}
                    onChange={e => set(Math.max(0, +e.target.value || 0))}
                    className="w-full min-w-0 text-center text-xl font-black text-slate-800 border border-slate-200 rounded-lg px-2 py-1 focus:outline-none bg-white mb-1.5 tabular-nums"
                  />
                  <p className="text-[11px] font-bold text-violet-600 tabular-nums truncate max-w-full">{fmt(sub)}</p>
                </div>
              );
            })}
          </div>

          {/* Porcentaje adicional al tiempo */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3 bg-violet-50/70 rounded-xl px-4 py-3 border border-violet-100">
            <div>
              <p className="text-[10px] font-black text-violet-600 uppercase tracking-wider mb-1.5">% Adicional al tiempo</p>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center bg-white border border-violet-300 rounded-xl px-2.5 py-1 focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-100">
                  <input
                    type="number"
                    min="0"
                    max="999"
                    value={porcentajeTiempo}
                    onChange={e => setPorcentajeTiempo(e.target.value)}
                    placeholder="0"
                    className="w-14 min-w-0 text-center text-lg font-black text-slate-800 focus:outline-none tabular-nums"
                  />
                  <span className="text-base font-black text-violet-400 pl-1">%</span>
                </div>
                {pct > 0 && (
                  <span className="text-xs font-bold text-violet-700 bg-violet-100 px-2 py-1 rounded-lg tabular-nums">
                    +{fmt(totalTiempoBase * pct / 100)}
                  </span>
                )}
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-[10px] font-black text-violet-400 uppercase tracking-wider mb-0.5">Base</p>
              <p className="text-sm font-black text-violet-700 tabular-nums">{fmt(totalTiempoBase)}</p>
            </div>
          </div>

          <div className="bg-violet-50 rounded-xl px-4 py-2.5 flex justify-between items-center border border-violet-100">
            <span className="text-xs sm:text-sm font-bold text-violet-700">Total por tiempo{pct > 0 ? ` (+${pct}%)` : ''}</span>
            <span className="text-sm sm:text-base font-black text-violet-800 tabular-nums">{fmt(totalTiempo)}</span>
          </div>
        </SectionCard>

        {/* ── 6. M² (sin desbordamiento de inputs) ── */}
        <SectionCard
          step={6}
          icon={<Ruler size={16} />}
          title="Cotización por M²"
          subtitle="Multiplica precio unitario por superficie total"
          accent="green"
          summaryText={totalM2 > 0 ? fmt(totalM2) : null}
          open={openSections.m2}
          onToggle={() => toggleSection('m2')}
          delay={185}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3.5">
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70 min-w-0">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">
                Precio por m²
              </label>
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-100 transition-all">
                <span className="text-base font-black text-slate-400 flex-shrink-0">$</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={precioM2}
                  onChange={e => setPrecioM2(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-w-0 text-right text-xl font-black text-slate-800 bg-transparent focus:outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70 min-w-0">
              <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">
                Metros cuadrados
              </label>
              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-100 transition-all">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={metrosCuadrados}
                  onChange={e => setMetrosCuadrados(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-w-0 text-right text-xl font-black text-slate-800 bg-transparent focus:outline-none tabular-nums"
                />
                <span className="text-sm font-black text-slate-400 flex-shrink-0">m²</span>
              </div>
            </div>
          </div>

          <div className="bg-emerald-50 rounded-xl px-4 py-2.5 flex justify-between items-center border border-emerald-100">
            <div>
              <p className="text-[10px] font-black text-emerald-600 uppercase tracking-wider">Subtotal m²</p>
              {(parseFloat(metrosCuadrados) > 0 && parseFloat(precioM2) > 0) && (
                <p className="text-xs text-emerald-700 tabular-nums">
                  {fmt(parseFloat(precioM2))} × {parseFloat(metrosCuadrados).toLocaleString('es-MX')} m²
                </p>
              )}
            </div>
            <span className="text-sm sm:text-base font-black text-emerald-800 tabular-nums">{fmt(totalM2)}</span>
          </div>
        </SectionCard>
      </div>

      {/* ── RIGHT COLUMN: sticky summary + actions ── */}
      <div className="w-full lg:w-[272px] xl:w-[296px] flex-shrink-0 lg:sticky lg:top-[68px] space-y-3.5 cot-card-in" style={{ animationDelay: '90ms' }}>

        {/* Totals card */}
        <div className="bg-white rounded-2xl border border-slate-200/75 shadow-sm overflow-hidden">
          <div className="bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 px-5 py-4 relative overflow-hidden">
            <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/10 pointer-events-none" />
            <p className="text-[10px] font-black text-blue-100 uppercase tracking-widest mb-1">Resumen en vivo</p>
            <p key={Math.round(total * 100)} className="text-2xl sm:text-[26px] font-black text-white tabular-nums tracking-tight cot-pop">
              {fmt(total)}
            </p>
            <p className="text-[11px] text-blue-100/85 mt-0.5">Total estimado</p>
          </div>

          <div className="p-4 space-y-3">
            {/* Barra proporcional visual */}
            {total > 0 && (
              <div className="flex h-2 rounded-full overflow-hidden bg-slate-100 gap-[1px]">
                {breakdownItems.filter(r => r.value > 0).map(r => (
                  <div
                    key={r.key}
                    className={`${r.bar} h-full transition-all duration-500`}
                    style={{ width: `${Math.max(4, (r.value / total) * 100)}%` }}
                    title={`${r.label}: ${fmt(r.value)} (${Math.round((r.value / total) * 100)}%)`}
                  />
                ))}
              </div>
            )}

            <div className="space-y-2">
              {breakdownItems.filter(r => r.value > 0).length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-2">
                  Agrega artículos, tiempo o m² para ver el desglose
                </p>
              ) : (
                breakdownItems.filter(r => r.value > 0).map(({ key, icon, label, value, color }) => (
                  <div key={key} className="flex items-center justify-between text-xs cot-row-in">
                    <span className="flex items-center gap-2 text-slate-600 font-semibold">
                      <span className={color}>{icon}</span>
                      {label}
                    </span>
                    <span className="font-black text-slate-800 tabular-nums">{fmt(value)}</span>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between">
              <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider">Total</span>
              <span className="text-sm font-black text-blue-600 tabular-nums">{fmt(total)}</span>
            </div>
          </div>
        </div>

        {/* Client mini card */}
        {selectedCliente && (
          <div className="bg-white rounded-2xl border border-slate-200/75 px-4 py-3 flex items-center gap-2.5 cot-row-in">
            <CheckCircle2 size={17} className="text-emerald-500 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider">Cliente</p>
              <p className="font-bold text-slate-800 text-xs truncate">{selectedCliente.nombre}</p>
              {selectedCliente.empresa && <p className="text-[11px] text-slate-400 truncate">{selectedCliente.empresa}</p>}
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black rounded-xl text-sm shadow-md shadow-blue-200/80 disabled:opacity-60 transition-all hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
            {saving ? 'Guardando…' : isEdit && !isDraft ? 'Guardar Cambios' : 'Generar Cotización'}
          </button>
          {(!isEdit || isDraft) && (
            <button
              type="button"
              onClick={handleSaveDraftBtn}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-sm transition-all active:scale-[0.98]"
            >
              <Save size={14} /> Guardar Borrador
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="w-full py-2.5 border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 font-bold rounded-xl text-sm transition-all active:scale-[0.98]"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Tab: Lista de cotizaciones ────────────────────────────────────────────────
const CotizacionesListTab = ({ cotizaciones, loading, error, readOnly, onView, onEdit, onDelete, onEstado }) => {
  const [confirmDel,   setConfirmDel]   = useState(null);
  const [filtroEstado, setFiltroEstado] = useState('todos');

  const filtered = filtroEstado === 'todos' ? cotizaciones : cotizaciones.filter(c => c.estado === filtroEstado);
  const counts = { pendiente: 0, aprobada: 0, rechazada: 0 };
  cotizaciones.forEach(c => { if (counts[c.estado] !== undefined) counts[c.estado]++; });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2.5">
        {Object.entries(ESTADO_MAP).map(([k, v]) => {
          const active = filtroEstado === k;
          return (
            <button
              type="button"
              key={k}
              onClick={() => setFiltroEstado(active ? 'todos' : k)}
              className={`bg-white rounded-2xl p-3.5 border text-center transition-all hover:shadow-sm active:scale-[0.98] ${
                active ? 'border-blue-400 ring-2 ring-blue-100 shadow-sm' : 'border-slate-100 hover:border-slate-200'
              }`}
            >
              <p className="text-2xl font-black text-slate-800 leading-none mb-1.5 tabular-nums">{counts[k]}</p>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${v.cls}`}>{v.label}</span>
            </button>
          );
        })}
      </div>

      {filtroEstado !== 'todos' && (
        <div className="flex items-center gap-2 cot-row-in">
          <span className="text-xs text-slate-500 font-medium">
            Filtrando por: <strong className="text-slate-700">{ESTADO_MAP[filtroEstado]?.label}</strong>
          </span>
          <button
            type="button"
            onClick={() => setFiltroEstado('todos')}
            className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline"
          >
            Mostrar todas
          </button>
        </div>
      )}

      {error && <ErrorMsg msg={error} />}
      {loading ? <Spinner /> : filtered.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-slate-400 gap-2 bg-white rounded-2xl border border-slate-100">
          <FileText size={34} className="text-slate-300" />
          <p className="text-sm font-semibold">No hay cotizaciones</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/75 shadow-sm overflow-hidden cot-card-in">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider px-4 py-2.5">Cliente</th>
                  <th className="hidden lg:table-cell text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider px-3 py-2.5">Descripción</th>
                  <th className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider px-3 py-2.5 whitespace-nowrap">Total</th>
                  <th className="text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider px-3 py-2.5 whitespace-nowrap">Estado</th>
                  <th className="hidden sm:table-cell text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider px-3 py-2.5 whitespace-nowrap">Fecha</th>
                  <th className="text-right text-[10.5px] font-bold text-slate-400 uppercase tracking-wider px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map((cot, idx) => (
                  <tr key={cot.id} className="hover:bg-blue-50/30 transition-colors cot-row-in" style={{ animationDelay: `${Math.min(idx * 25, 200)}ms` }}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-800 text-sm leading-tight truncate max-w-[180px] sm:max-w-[220px]">{cot.clientes?.nombre || '—'}</p>
                      {cot.clientes?.empresa && <p className="text-[11px] text-slate-400 truncate max-w-[180px] sm:max-w-[220px]">{cot.clientes.empresa}</p>}
                      <p className="sm:hidden text-[10px] text-slate-400 mt-0.5">{fmtDate(cot.created_at)}</p>
                    </td>
                    <td className="hidden lg:table-cell px-3 py-3 text-slate-500 max-w-[200px]">
                      <p className="truncate text-xs">{cot.descripcion || '—'}</p>
                    </td>
                    <td className="px-3 py-3 font-black text-slate-800 whitespace-nowrap tabular-nums text-xs sm:text-sm">{fmt(cot.total)}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {readOnly ? (
                        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${ESTADO_MAP[cot.estado]?.cls}`}>
                          {ESTADO_MAP[cot.estado]?.label}
                        </span>
                      ) : (
                        <select value={cot.estado} onChange={e => onEstado(cot.id, e.target.value)}
                          className={`text-[11px] font-bold px-2 py-1 rounded-full border-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-200 ${ESTADO_MAP[cot.estado]?.cls}`}>
                          {Object.entries(ESTADO_MAP).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                      )}
                    </td>
                    <td className="hidden sm:table-cell px-3 py-3 text-slate-400 text-xs whitespace-nowrap">{fmtDate(cot.created_at)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {confirmDel === cot.id ? (
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <button onClick={() => { onDelete(cot.id); setConfirmDel(null); }}
                            className="text-xs bg-red-600 text-white font-bold px-2.5 py-1 rounded-lg hover:bg-red-700">Borrar</button>
                          <button onClick={() => setConfirmDel(null)}
                            className="text-xs bg-slate-100 text-slate-600 font-bold px-2 py-1 rounded-lg">No</button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-0.5 justify-end">
                          <button onClick={() => onView(cot)} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-colors" title="Ver detalle"><Eye size={14} /></button>
                          <button onClick={() => generateCotizacionPDF(cot)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Descargar PDF"><Download size={14} /></button>
                          <button onClick={() => generateCotizacionWord(cot)} className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors" title="Descargar Word (Editable)"><FileText size={14} /></button>
                          {!readOnly && <>
                            <button onClick={() => onEdit(cot)} className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-colors" title="Editar"><Pencil size={14} /></button>
                            <button onClick={() => setConfirmDel(cot.id)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Eliminar"><Trash2 size={14} /></button>
                          </>}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Tab: Lista de borradores ──────────────────────────────────────────────────
const BorradoresListTab = ({ drafts, clientes, onResume, onDelete }) => {
  if (drafts.length === 0) return (
    <div className="flex flex-col items-center py-20 text-slate-400 gap-3">
      <FileText size={38} /><p>No hay borradores guardados</p>
    </div>
  );
  return (
    <div className="grid gap-3">
      {drafts.map(d => {
        const cliente = clientes.find(c => String(c.id) === String(d.cliente_id));
        const nombreCliente = cliente ? cliente.nombre : (d.cliente_id ? 'Cliente desconocido' : 'Sin cliente asignado');
        const countArts = (d.articulos?.length || 0) + (d.herramientas?.length || 0);

        return (
          <div key={d.id} className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex justify-between items-center gap-4 hover:border-blue-200 transition-colors">
            <div className="min-w-0 flex-1">
              <p className="font-black text-slate-800 text-base">{nombreCliente}</p>
              <p className="text-sm text-slate-500 whitespace-pre-line line-clamp-2">{d.descripcion?.trim() || 'Sin descripción'}</p>
              <div className="flex items-center gap-3 mt-2 text-xs font-bold text-slate-400">
                <span className="flex items-center gap-1"><Clock size={12}/> {new Date(d.timestamp).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' })}</span>
                {countArts > 0 && <span>• {countArts} {countArts === 1 ? 'ítem' : 'ítems'}</span>}
                {d.total > 0 && <span className="text-blue-600">• {fmt(d.total)}</span>}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => onResume(d)} className="flex items-center gap-1 bg-blue-50 text-blue-600 px-4 py-2 rounded-xl text-sm font-bold hover:bg-blue-100 transition-colors">
                <Pencil size={14}/> Continuar
              </button>
              <button onClick={() => onDelete(d.id)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors" title="Eliminar borrador">
                <Trash2 size={16}/>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ── Componente principal ──────────────────────────────────────────────────────
const CotizacionesComplexSection = ({ currentUser, readOnly = false }) => {
  const [activeTab, setActiveTab] = useState('cotizaciones');
  const [showForm,  setShowForm]  = useState(false);
  const [editCot,   setEditCot]   = useState(null);
  const [viewCot,   setViewCot]   = useState(null);

  const [cotizaciones,    setCotizaciones]    = useState([]);
  const [clientes,        setClientes]        = useState([]);
  const [catArticulos,    setCatArticulos]    = useState([]);
  const [catHerramientas, setCatHerramientas] = useState([]);
  const [trabajadores,    setTrabajadores]    = useState([]);
  const [drafts,          setDrafts]          = useState(() => JSON.parse(localStorage.getItem('ecg_cotizacion_drafts') || '[]'));

  const [loadingCot, setLoadingCot] = useState(true);
  const [loadingCat, setLoadingCat] = useState(true);
  const [errorCot,   setErrorCot]   = useState('');
  const [errorCat,   setErrorCat]   = useState('');

  const fetchCotizaciones = useCallback(async () => {
    setLoadingCot(true); setErrorCot('');
    try { setCotizaciones(await apiGetCotizaciones()); }
    catch (e) { setErrorCot(e.message); }
    finally { setLoadingCot(false); }
  }, []);

  const fetchCatalogos = useCallback(async () => {
    setLoadingCat(true); setErrorCat('');
    try {
      const [cl, ar, he] = await Promise.all([apiGetClientes(), apiGetArticulos(), apiGetHerramientas()]);
      setClientes(cl); setCatArticulos(ar); setCatHerramientas(he);
    } catch (e) { setErrorCat(e.message); }
    finally { setLoadingCat(false); }
  }, []);

  const fetchTrabajadores = useCallback(async () => {
    try {
      const res  = await fetch('/api/users', { headers: authHeaders(false) });
      const data = await res.json();
      setTrabajadores((data.users || []).filter(u => u.nivel >= 1));
    } catch { /* ignorar */ }
  }, []);

  useEffect(() => {
    fetchCotizaciones(); fetchCatalogos(); fetchTrabajadores();
  }, [fetchCotizaciones, fetchCatalogos, fetchTrabajadores]);

  const handleSaveCot = async (fields) => {
    await apiCreateCotizacion(fields);
    if (editCot?.isDraft) {
      handleDeleteDraft(editCot.id);
    }
    await fetchCotizaciones();
    setShowForm(false);
    setEditCot(null);
  };

  const handleUpdateCot = async (fields) => {
    await apiUpdateCotizacion(editCot.id, fields);
    await fetchCotizaciones();
    setEditCot(null);
  };

  const handleSaveDraft = (payload) => {
    const newDraft = {
      ...payload,
      descripcion: String(payload.descripcion || ''),
      timestamp: Date.now(),
    };
    setDrafts(prev => {
      const next = [...prev];
      if (newDraft.id) {
        const idx = next.findIndex(d => d.id === newDraft.id);
        if (idx >= 0) next[idx] = { ...next[idx], ...newDraft };
        else next.push(newDraft);
      } else {
        next.push({ ...newDraft, id: 'draft_' + Date.now(), isDraft: true });
      }
      localStorage.setItem('ecg_cotizacion_drafts', JSON.stringify(next));
      return next;
    });
    setShowForm(false);
    setEditCot(null);
  };

  const handleDeleteDraft = (id) => {
    const newDrafts = drafts.filter(d => d.id !== id);
    setDrafts(newDrafts);
    localStorage.setItem('ecg_cotizacion_drafts', JSON.stringify(newDrafts));
  };

  const handleDeleteCot = async (id) => {
    await apiDeleteCotizacion(id);
    setCotizaciones(p => p.filter(c => c.id !== id));
  };

  const [trabajoCreado, setTrabajoCreado] = useState(null);
  const [ganttModal,    setGanttModal]    = useState(null);

  const handleEstado = async (id, estado) => {
    const updated = await apiUpdateCotizacion(id, { estado });
    setCotizaciones(p => p.map(c => c.id === id ? updated : c));
    if (estado === 'aprobada') {
      try {
        const result = await apiCreateTrabajo({
          cotizacion_id: String(id),
          folio:         updated.folio || '',
          cliente:       updated.clientes?.nombre || 'Cliente',
          descripcion:   `Cotización ${updated.folio || id} aprobada.`,
        });
        setTrabajoCreado(result.trabajo);
      } catch (e) {
        if (!e.message?.includes('Ya existe')) console.warn('Trabajo:', e.message);
      }
      setGanttModal(updated);
    }
  };

  const formProps = {
    clientes, catalogoArticulos: catArticulos, catalogoHerramientas: catHerramientas, trabajadores,
  };

  const tabs = [
    { id: 'cotizaciones',   label: 'Cotizaciones',  icon: <FileText size={14} />  },
    ...(!readOnly ? [
      { id: 'borradores',   label: `Borradores (${drafts.length})`, icon: <Save size={14} /> },
      { id: 'clientes',     label: 'Clientes',      icon: <Users size={14} />     },
      { id: 'articulos',    label: 'Artículos',     icon: <Package size={14} />   },
      { id: 'herramientas', label: 'Herramientas',  icon: <Wrench size={14} />    },
    ] : []),
  ];

  const inFormMode = showForm || editCot;

  return (
    <div>
      {viewCot && <DetalleCotizacionModal cot={viewCot} onClose={() => setViewCot(null)} />}
      {ganttModal && (
        <GanttPlanModal
          cot={ganttModal}
          trabajadores={trabajadores}
          onClose={() => setGanttModal(null)}
        />
      )}

      {/* Toast: trabajo creado */}
      {trabajoCreado && (
        <div className="fixed bottom-6 right-6 z-[600] flex items-center gap-3 bg-green-600 text-white px-5 py-3.5 rounded-2xl shadow-xl shadow-green-900/20 animate-fade-in">
          <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
            <ClipboardList size={16} />
          </div>
          <div>
            <p className="font-bold text-sm">¡Trabajo creado!</p>
            <p className="text-xs text-green-100">Código: <span className="font-mono font-black tracking-wider">{trabajoCreado.codigo}</span></p>
          </div>
          <button onClick={() => setTrabajoCreado(null)} className="ml-2 p-1 rounded-lg hover:bg-white/20 transition-colors">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Cotizaciones</h1>
          <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
            {readOnly ? 'Vista de cotizaciones (solo lectura)' : 'Crea presupuestos y administra tus catálogos'}
          </p>
        </div>
        {!readOnly && activeTab === 'cotizaciones' && !inFormMode && (
          <button onClick={() => setShowForm(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-sm text-sm transition-all hover:-translate-y-0.5 active:scale-[0.98] whitespace-nowrap">
            <Plus size={16} /> Nueva Cotización
          </button>
        )}
      </div>

      <div className="flex gap-1 bg-slate-100/90 border border-slate-200/70 rounded-xl p-1 mb-5 overflow-x-auto no-scrollbar max-w-full w-fit">
        {tabs.map(t => (
          <button key={t.id} onClick={() => { setActiveTab(t.id); setShowForm(false); setEditCot(null); }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap active:scale-95 ${
              activeTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}>
            {t.icon}{t.label}
          </button>
        ))}
      </div>

      {activeTab === 'cotizaciones' && (
        inFormMode ? (
          <CotizacionForm
            key={editCot?.id || 'new'}
            {...formProps}
            initial={editCot}
            isEdit={!!editCot && !editCot.isDraft}
            onSave={editCot && !editCot.isDraft ? handleUpdateCot : handleSaveCot}
            onSaveDraft={handleSaveDraft}
            onCancel={() => { setShowForm(false); setEditCot(null); }}
          />
        ) : (
          <CotizacionesListTab
            cotizaciones={cotizaciones}
            loading={loadingCot}
            error={errorCot}
            readOnly={readOnly}
            onView={setViewCot}
            onEdit={(cot) => setEditCot(cot)}
            onDelete={handleDeleteCot}
            onEstado={handleEstado}
          />
        )
      )}

      {activeTab === 'borradores' && !readOnly && (
        <BorradoresListTab
          drafts={drafts}
          clientes={clientes}
          onResume={(d) => { setEditCot(d); setShowForm(true); setActiveTab('cotizaciones'); }}
          onDelete={handleDeleteDraft}
        />
      )}

      {activeTab === 'clientes' && (
        <CatalogoManager
          title="Clientes" items={clientes} loading={loadingCat} error={errorCat}
          columns={[
            { key: 'nombre',   label: 'Nombre'   },
            { key: 'empresa',  label: 'Empresa'  },
            { key: 'correo',   label: 'Correo'   },
            { key: 'telefono', label: 'Teléfono' },
          ]}
          onAdd={async (d) => { const c = await apiCreateCliente(d); setClientes(p => [...p, c].sort((a, b) => a.nombre.localeCompare(b.nombre))); }}
          onEdit={async (id, d) => { const c = await apiUpdateCliente(id, d); setClientes(p => p.map(i => i.id === id ? c : i)); }}
          onDelete={async (id) => { await apiDeleteCliente(id); setClientes(p => p.filter(i => i.id !== id)); }}
          addForm={({ initial, onSave, onClose, isEdit }) => (
            <SimpleModal title={isEdit ? 'Editar Cliente' : 'Nuevo Cliente'}
              fields={[
                { key: 'nombre',   label: 'Nombre *',   placeholder: 'Nombre completo' },
                { key: 'empresa',  label: 'Empresa',    placeholder: 'Empresa o razón social' },
                { key: 'correo',   label: 'Correo',     placeholder: 'correo@ejemplo.com', type: 'email' },
                { key: 'telefono', label: 'Teléfono',   placeholder: '+52 555 000 0000', type: 'tel' },
              ]}
              initial={initial || {}} onSave={onSave} onClose={onClose} />
          )}
        />
      )}

      {activeTab === 'articulos' && (
        <CatalogoManager
          title="Catálogo de Artículos y Materiales" items={catArticulos} loading={loadingCat} error={errorCat}
          columns={[
            { key: 'codigo', label: 'Código', render: v => <span className="font-mono text-[10px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 font-bold">{v || '—'}</span> },
            { key: 'nombre', label: 'Nombre' },
            { key: 'categoria', label: 'Categoría', render: v => <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">{v || 'Otros'}</span> },
            { key: 'precio', label: 'Precio', render: v => <span className="font-bold">{fmt(v)}</span> },
            { key: 'unidad', label: 'Unidad' },
          ]}
          onAdd={async (d) => { 
            const tablaOrigen = d.tabla_origen || 'articulos_catalogo';
            const a = await apiCreateArticulo({ ...d, tabla_origen: tablaOrigen }); 
            const normalized = { ...a, nombre: a.nombre || a.descripcion, tabla_origen: a.tabla_origen || tablaOrigen, categoria: a.categoria || d.categoria || 'Otros' };
            setCatArticulos(p => [...p, normalized].sort((x, y) => (x.nombre || '').localeCompare(y.nombre || ''))); 
          }}
          onEdit={async (id, d) => { 
            const item = catArticulos.find(i => i.id === id);
            const tablaOrigen = item?.tabla_origen || 'articulos_catalogo';
            const a = await apiUpdateArticulo(id, { ...d, tabla_origen: tablaOrigen }); 
            const normalized = { ...item, ...a, nombre: a.nombre || a.descripcion, tabla_origen: a.tabla_origen || tablaOrigen, categoria: a.categoria || d.categoria || item?.categoria || 'Otros' };
            setCatArticulos(p => p.map(i => i.id === id ? normalized : i)); 
          }}
          onDelete={async (id) => { 
            const item = catArticulos.find(i => i.id === id);
            await apiDeleteArticulo(id, item?.tabla_origen || 'articulos_catalogo'); 
            setCatArticulos(p => p.filter(i => i.id !== id)); 
          }}
          addForm={({ initial, onSave, onClose, isEdit }) => (
            <SimpleModal title={isEdit ? 'Editar Artículo' : 'Nuevo Artículo'}
              fields={[
                ...(isEdit ? [] : [{ 
                  key: 'tabla_origen', 
                  label: 'Tabla / Destino *', 
                  type: 'select', 
                  options: [
                    { value: 'articulos_catalogo', label: 'Otros (General)' },
                    { value: 'tubos', label: 'Tubos / Tubería' },
                    { value: 'conectores', label: 'Conectores / Coples' },
                    { value: 'coples', label: 'Coples' },
                    { value: 'abrazaderas', label: 'Abrazaderas' },
                    { value: 'cables', label: 'Cables' },
                    { value: 'iluminacion', label: 'Iluminación' },
                    { value: 'cajas_registros', label: 'Cajas y Registros' },
                    { value: 'fontaneria_y_valvulas', label: 'Fontanería y Baños' },
                    { value: 'cajas_y_tableros', label: 'Cajas y Tableros' },
                    { value: 'sistemas_tierra_y_protecciones', label: 'Sistemas Tierra' },
                    { value: 'herramientas_y_estructuras', label: 'Herramientas y Estructuras' },
                    { value: 'interruptores', label: 'Interruptores' },
                    { value: 'accesorios_varios', label: 'Accesorios Varios' },
                  ]
                }]),
                { key: 'codigo', label: 'Código', placeholder: 'Ej. tpd13, cxlp01...' },
                { key: 'nombre', label: 'Nombre / Descripción *', placeholder: 'Nombre del artículo' },
                {
                  key: 'categoria',
                  label: 'Categoría Mostrar',
                  placeholder: 'Ej. Tubos, Cables, BAÑOS...',
                  suggestions: [...new Set(catArticulos.map(i => i.categoria).filter(Boolean))].sort(),
                },
                { key: 'precio', label: 'Precio ($)', placeholder: '0.00', type: 'number' },
                { key: 'unidad', label: 'Unidad', placeholder: 'pza, m, tramo, etc.' },
              ]}
              initial={initial ? { ...initial, nombre: initial.nombre || initial.descripcion } : { tabla_origen: 'articulos_catalogo' }} 
              onSave={onSave} onClose={onClose} />
          )}
        />
      )}

      {activeTab === 'herramientas' && (
        <CatalogoManager
          title="Catálogo de Herramientas" items={catHerramientas} loading={loadingCat} error={errorCat}
          columns={[
            { key: 'nombre',              label: 'Nombre' },
            { key: 'precio_renta_diaria', label: 'Precio/día', render: v => <span className="font-bold">{fmt(v)}</span> },
            { key: 'unidad',              label: 'Unidad' },
          ]}
          onAdd={async (d) => { const h = await apiCreateHerramienta(d); setCatHerramientas(p => [...p, h].sort((a, b) => a.nombre.localeCompare(b.nombre))); }}
          onEdit={async (id, d) => { const h = await apiUpdateHerramienta(id, d); setCatHerramientas(p => p.map(i => i.id === id ? h : i)); }}
          onDelete={async (id) => { await apiDeleteHerramienta(id); setCatHerramientas(p => p.filter(i => i.id !== id)); }}
          addForm={({ initial, onSave, onClose, isEdit }) => (
            <SimpleModal title={isEdit ? 'Editar Herramienta' : 'Nueva Herramienta'}
              fields={[
                { key: 'nombre',              label: 'Nombre *',         placeholder: 'Nombre de la herramienta' },
                { key: 'precio_renta_diaria', label: 'Precio renta/día', placeholder: '0.00', type: 'number' },
                { key: 'unidad',              label: 'Unidad',           placeholder: 'pza, juego, kit, etc.' },
              ]}
              initial={initial || {}} onSave={onSave} onClose={onClose} />
          )}
        />
      )}
    </div>
  );
};

export default CotizacionesComplexSection;
