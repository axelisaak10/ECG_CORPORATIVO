import { useState, useEffect, useMemo } from 'react';
import {
  Plus, X, Edit2, Trash2, GanttChartSquare, User, CalendarRange,
  ClipboardList, Check, ArrowUpDown, Filter, Layers, Calendar,
  Clock, CheckCircle2, AlertCircle, RotateCcw,
} from 'lucide-react';
import {
  apiGetGanttProyectos, apiCreateGanttProyecto, apiUpdateGanttProyecto, apiDeleteGanttProyecto,
  apiGetGanttTareas, apiCreateGanttTarea, apiUpdateGanttTarea, apiDeleteGanttTarea,
  apiCreateTarea, apiGetUsers,
} from '../../utils/api';

const PALETTE = [
  '#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed',
  '#ea580c', '#0891b2', '#db2777', '#0d9488', '#65a30d',
];

const AREAS = [
  'Operaciones', 'Obra Civil', 'Herrería', 'Acabados',
  'Eléctrico', 'IT', 'Administración', 'Comercial',
  'Producción', 'Mantenimiento', 'Diseño', 'Otro',
];

const PRIORIDADES = [
  { value: 'baja',    label: 'Baja',    color: '#64748b', bg: '#f1f5f9', border: '#cbd5e1', rank: 1 },
  { value: 'media',   label: 'Media',   color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe', rank: 2 },
  { value: 'alta',    label: 'Alta',    color: '#ea580c', bg: '#fff7ed', border: '#fed7aa', rank: 3 },
  { value: 'urgente', label: 'Urgente', color: '#dc2626', bg: '#fef2f2', border: '#fecaca', rank: 4 },
];

const SORT_OPTIONS = [
  { value: 'fecha_inicio', label: 'Fecha de inicio (cronológico)' },
  { value: 'area',         label: 'Agrupar por área / partida' },
  { value: 'prioridad',    label: 'Prioridad (urgente → baja)' },
  { value: 'porcentaje',   label: 'Avance (menor → mayor)' },
  { value: 'orden',        label: 'Orden manual' },
];

const DAY_MS = 86400000;

const getPrioridad = (v) => PRIORIDADES.find(p => p.value === String(v || '').toLowerCase()) ?? PRIORIDADES[1];

const parseDate = (d) => {
  if (!d) return new Date(NaN);
  const base = String(d).slice(0, 10);
  return new Date(`${base}T00:00:00`);
};

const today = () => new Date().toISOString().split('T')[0];

const addDays = (d, n) => {
  const dt = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  dt.setDate(dt.getDate() + n);
  return dt.toISOString().split('T')[0];
};

const fmtDateShort = (d) => {
  const dt = parseDate(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }).replace('.', '');
};

const fmtDateFull = (d) => {
  const dt = parseDate(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '');
};

const durationDays = (t) => {
  const s = parseDate(t.fecha_inicio).getTime();
  const e = parseDate(t.fecha_fin).getTime();
  if (Number.isNaN(s) || Number.isNaN(e)) return 1;
  return Math.max(1, Math.round((e - s) / DAY_MS) + 1);
};

// Ajusta colores pastel demasiado claros para que tengan buen contraste
function normalizeBarColor(rawColor, fallback = '#2563eb') {
  const hex = String(rawColor || '').trim();
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m) return fallback;
  return hex;
}

function getLuminance(hex) {
  const m = String(hex || '').match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return 0.5;
  const toLin = (c) => {
    const s = parseInt(c, 16) / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(m[1]) + 0.7152 * toLin(m[2]) + 0.0722 * toLin(m[3]);
}

function computeTimeline(tareas) {
  const valid = tareas.filter(t => !Number.isNaN(parseDate(t.fecha_inicio).getTime()) && !Number.isNaN(parseDate(t.fecha_fin).getTime()));
  if (!valid.length) return null;
  const starts = valid.map(t => parseDate(t.fecha_inicio).getTime());
  const ends   = valid.map(t => parseDate(t.fecha_fin).getTime() + DAY_MS);
  const rawMin = Math.min(...starts);
  const rawMax = Math.max(...ends);
  // Añadir un pequeño margen de 1 día a cada lado para que las barras no queden pegadas a los bordes
  const min = rawMin - DAY_MS;
  const max = rawMax + DAY_MS;
  const total = Math.max(max - min, DAY_MS * 3);
  return { min, max, rawMin, rawMax, total, totalDays: Math.max(1, Math.round((rawMax - rawMin) / DAY_MS)) };
}

function getMonthCols(tl) {
  const { min, max, total } = tl;
  const months = [];
  let cur = new Date(new Date(min).getFullYear(), new Date(min).getMonth(), 1);
  while (cur.getTime() < max) {
    const s = Math.max(cur.getTime(), min);
    const next = new Date(cur.getFullYear(), cur.getMonth() + 1, 1);
    const e = Math.min(next.getTime(), max);
    if (e > s) {
      const label = cur.toLocaleDateString('es-MX', { month: 'short', year: 'numeric' }).replace('.', '');
      months.push({
        key: `${cur.getFullYear()}-${cur.getMonth()}`,
        label: label.charAt(0).toUpperCase() + label.slice(1),
        left: ((s - min) / total) * 100,
        width: ((e - s) / total) * 100,
        isMonthStart: cur.getTime() >= min,
      });
    }
    cur = next;
  }
  return months;
}

function getWeekTicks(tl) {
  const { min, max, total } = tl;
  const totalDays = total / DAY_MS;
  if (totalDays > 160) return [];
  const stepDays = totalDays > 75 ? 14 : 7;
  const ticks = [];
  const startDt = new Date(min);
  const day = startDt.getDay();
  const diffToMon = (day === 0 ? 1 : 8 - day) % 7;
  let cur = new Date(startDt.getFullYear(), startDt.getMonth(), startDt.getDate() + diffToMon);
  while (cur.getTime() < max) {
    const left = ((cur.getTime() - min) / total) * 100;
    if (left > 1.5 && left < 98.5) {
      ticks.push({
        key: cur.toISOString(),
        label: cur.getDate(),
        left,
      });
    }
    cur = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + stepDays);
  }
  return ticks;
}

function getTodayPct(tl) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() + DAY_MS / 2;
  if (todayStart < tl.min || todayStart > tl.max) return null;
  return ((todayStart - tl.min) / tl.total) * 100;
}

function barProps(t, tl) {
  const s = parseDate(t.fecha_inicio).getTime();
  const e = Math.max(parseDate(t.fecha_fin).getTime() + DAY_MS, s + DAY_MS);
  const leftPct  = Math.max(0, ((s - tl.min) / tl.total) * 100);
  const widthPct = Math.min(100 - leftPct, Math.max(2, ((e - s) / tl.total) * 100));
  return { leftPct, widthPct, left: `${leftPct}%`, width: `${widthPct}%` };
}

function getTaskStatus(t) {
  const pct = Number(t.porcentaje) || 0;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const endTs = parseDate(t.fecha_fin).getTime();
  if (pct >= 100) return { label: 'Completada', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200', dot: '#059669' };
  if (!Number.isNaN(endTs) && endTs < todayStart) return { label: 'Atrasada', cls: 'text-red-700 bg-red-50 border-red-200', dot: '#dc2626' };
  if (pct > 0) return { label: 'En progreso', cls: 'text-blue-700 bg-blue-50 border-blue-200', dot: '#2563eb' };
  return { label: 'Pendiente', cls: 'text-slate-600 bg-slate-100 border-slate-200', dot: '#94a3b8' };
}

// ── Color picker ──────────────────────────────────────────────────────────────
const ColorPicker = ({ value, onChange }) => (
  <div className="flex flex-wrap gap-2">
    {PALETTE.map(c => (
      <button
        key={c}
        type="button"
        onClick={() => onChange(c)}
        className="w-7 h-7 rounded-full border-2 transition-all flex items-center justify-center hover:scale-110"
        style={{
          background: c,
          borderColor: value === c ? '#0f172a' : 'transparent',
          boxShadow: value === c ? '0 0 0 2px white inset' : 'none',
        }}
      >
        {value === c && <Check size={12} className="text-white" strokeWidth={3} />}
      </button>
    ))}
  </div>
);

// ── Modal base ────────────────────────────────────────────────────────────────
const Modal = ({ title, subtitle, onClose, children }) => (
  <div className="fixed inset-0 z-[500] flex items-center justify-center p-4">
    <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
    <div className="relative bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg z-10 overflow-hidden">
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
        <div>
          <h3 className="font-extrabold text-slate-800 text-base leading-tight">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200/70 transition-colors">
          <X size={16} className="text-slate-500" />
        </button>
      </div>
      {children}
    </div>
  </div>
);

// ── Modal proyecto ────────────────────────────────────────────────────────────
const ProyectoModal = ({ initial, onSave, onClose }) => {
  const [form, setForm] = useState({ nombre: '', descripcion: '', color: PALETTE[0], ...initial });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const save = () => {
    if (!form.nombre.trim()) return;
    onSave(form);
    onClose();
  };
  return (
    <Modal title={initial ? 'Editar diagrama de Gantt' : 'Nuevo diagrama de Gantt'} onClose={onClose}>
      <div className="px-6 py-5 space-y-4">
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Nombre del proyecto *</label>
          <input
            value={form.nombre}
            onChange={e => set('nombre', e.target.value)}
            placeholder="Ej. Remodelación Sucursal Norte"
            autoFocus
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Descripción</label>
          <textarea
            value={form.descripcion}
            onChange={e => set('descripcion', e.target.value)}
            rows={2}
            placeholder="Alcance general del cronograma..."
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 resize-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Color identificador</label>
          <ColorPicker value={form.color} onChange={v => set('color', v)} />
        </div>
      </div>
      <div className="px-6 py-4 flex gap-3 justify-end border-t border-slate-100 bg-slate-50/50">
        <button onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-bold hover:bg-slate-50">Cancelar</button>
        <button onClick={save} className="px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 shadow-sm transition-colors">Guardar</button>
      </div>
    </Modal>
  );
};

// ── Modal tarea ───────────────────────────────────────────────────────────────
const TareaModal = ({ initial, proyectoColor, proyectoNombre, usuarios, areasExistentes, onSave, onClose }) => {
  const t0 = today();
  const [form, setForm] = useState({
    nombre: '', descripcion: '', responsable: '', area: 'Operaciones', prioridad: 'media',
    fecha_inicio: t0, fecha_fin: addDays(t0, 7), porcentaje: 0,
    color: proyectoColor || PALETTE[0], orden: 0,
    ...initial,
  });
  const [crearTarea, setCrearTarea] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const areaOptions = useMemo(() => {
    return [...new Set([...AREAS, ...(areasExistentes || []), form.area].filter(Boolean))];
  }, [areasExistentes, form.area]);

  const save = () => {
    if (!form.nombre.trim()) return;
    const safeFin = form.fecha_fin < form.fecha_inicio ? form.fecha_inicio : form.fecha_fin;
    onSave({ ...form, fecha_fin: safeFin }, crearTarea && !initial);
    onClose();
  };

  const prio = getPrioridad(form.prioridad);
  const dias = durationDays({ fecha_inicio: form.fecha_inicio, fecha_fin: form.fecha_fin < form.fecha_inicio ? form.fecha_inicio : form.fecha_fin });

  return (
    <Modal
      title={initial ? 'Editar actividad' : 'Nueva actividad'}
      subtitle={proyectoNombre ? `Proyecto: ${proyectoNombre}` : undefined}
      onClose={onClose}
    >
      <div className="px-6 py-5 space-y-4 max-h-[65vh] overflow-y-auto">
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Nombre *</label>
          <input
            value={form.nombre}
            onChange={e => set('nombre', e.target.value)}
            placeholder="Ej. Remodelación de muros"
            autoFocus
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Descripción</label>
          <textarea
            value={form.descripcion}
            onChange={e => set('descripcion', e.target.value)}
            rows={2}
            placeholder="Detalles, entregables o notas..."
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 resize-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Responsable</label>
          <select
            value={form.responsable}
            onChange={e => set('responsable', e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          >
            <option value="">— Sin asignar —</option>
            {form.responsable && !usuarios.some(u => u.name === form.responsable) && (
              <option value={form.responsable}>{form.responsable}</option>
            )}
            {usuarios.map(u => (
              <option key={u.id} value={u.name}>{u.name} ({u.role})</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Área / Partida</label>
            <select
              value={form.area}
              onChange={e => set('area', e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            >
              {areaOptions.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Prioridad</label>
            <select
              value={form.prioridad}
              onChange={e => set('prioridad', e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              style={{ color: prio.color }}
            >
              {PRIORIDADES.map(p => <option key={p.value} value={p.value} style={{ color: p.color }}>{p.label}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Inicio *</label>
            <input
              type="date"
              value={form.fecha_inicio}
              onChange={e => {
                const next = e.target.value;
                setForm(f => ({ ...f, fecha_inicio: next, fecha_fin: f.fecha_fin < next ? next : f.fecha_fin }));
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Fin * <span className="font-normal text-slate-400 normal-case">({dias} día{dias !== 1 ? 's' : ''})</span>
            </label>
            <input
              type="date"
              value={form.fecha_fin}
              onChange={e => set('fecha_fin', e.target.value)}
              min={form.fecha_inicio}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>
        <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Avance</label>
            <span className="text-sm font-black tabular-nums" style={{ color: form.color }}>{form.porcentaje}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={form.porcentaje}
            onChange={e => set('porcentaje', Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer"
          />
          <div className="flex justify-between mt-2 gap-1">
            {[0, 25, 50, 75, 100].map(pct => (
              <button
                key={pct}
                type="button"
                onClick={() => set('porcentaje', pct)}
                className={`flex-1 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                  form.porcentaje === pct
                    ? 'bg-slate-800 text-white'
                    : 'bg-white border border-slate-200 text-slate-500 hover:bg-slate-100'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Color de barra</label>
          <ColorPicker value={form.color} onChange={v => set('color', v)} />
        </div>
        {!initial && (
          <label className="flex items-center gap-3 p-3 rounded-xl bg-blue-50 border border-blue-100 cursor-pointer hover:bg-blue-100/70 transition-colors">
            <input
              type="checkbox"
              checked={crearTarea}
              onChange={e => setCrearTarea(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-600"
            />
            <div>
              <p className="text-sm font-bold text-blue-800">Crear también en Tareas (Kanban)</p>
              <p className="text-xs text-blue-600">Se asignará automáticamente al responsable en el tablero</p>
            </div>
          </label>
        )}
      </div>
      <div className="px-6 py-4 flex gap-3 justify-end border-t border-slate-100 bg-slate-50/50">
        <button onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-bold hover:bg-slate-50">Cancelar</button>
        <button onClick={save} className="px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 shadow-sm transition-colors">Guardar</button>
      </div>
    </Modal>
  );
};

// ── Fila de tarea dentro del Gantt ────────────────────────────────────────────
const GanttRow = ({ t, idx, timeline, months, weekTicks, todayPct, fitMode, isAdmin, onEdit, onDelete, onToKanban }) => {
  const bp        = barProps(t, timeline);
  const prio      = getPrioridad(t.prioridad);
  const barColor  = normalizeBarColor(t.color);
  const pct       = Math.max(0, Math.min(100, Number(t.porcentaje) || 0));
  const dias      = durationDays(t);
  const status    = getTaskStatus(t);
  const showInsideLabel = bp.widthPct >= (fitMode ? 24 : 14);
  const textOnDark = getLuminance(barColor) < 0.52;

  return (
    <div
      className={`flex items-stretch group border-b border-slate-100 last:border-0 transition-colors ${
        idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'
      } hover:bg-blue-50/35`}
    >
      {/* Columna fija de información de tarea */}
      <div className={`${fitMode ? 'w-[190px] sm:w-[220px] lg:w-[260px] px-3 py-2.5' : 'w-[280px] sm:w-[300px] px-4 py-3 sticky left-0 z-10'} flex-shrink-0 border-r border-slate-200/80 flex flex-col justify-center gap-0.5 bg-inherit group-hover:bg-blue-50/90 transition-colors`}>
        <div className="flex items-start justify-between gap-1.5">
          <div className="flex items-start gap-1.5 min-w-0 flex-1">
            <span
              className="w-2 h-2 rounded-full flex-shrink-0 mt-1.5 ring-2 ring-white shadow-sm"
              style={{ background: barColor }}
            />
            <p
              className="text-[12px] font-bold text-slate-800 leading-snug line-clamp-2"
              title={t.nombre}
            >
              {t.nombre}
            </p>
          </div>
          <span
            className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full flex-shrink-0 border leading-tight"
            style={{ background: prio.bg, color: prio.color, borderColor: prio.border }}
          >
            {prio.label}
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 pl-3.5 text-[10.5px] text-slate-500">
          {t.responsable && (
            <span className="inline-flex items-center gap-1 truncate max-w-[125px]" title={t.responsable}>
              <User size={10} className="text-slate-400 flex-shrink-0" />
              <span className="truncate font-medium">{t.responsable}</span>
            </span>
          )}
          {t.area && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold text-[9.5px]">
              {t.area}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-1.5 pl-3.5 text-[9.5px] text-slate-400 font-medium tabular-nums">
          <span className="inline-flex items-center gap-1 truncate">
            <Calendar size={9} className="text-slate-400 flex-shrink-0" />
            {fmtDateShort(t.fecha_inicio)} → {fitMode ? fmtDateShort(t.fecha_fin) : fmtDateFull(t.fecha_fin)}
          </span>
          <span className="font-bold text-slate-500 bg-slate-100/80 px-1 py-0.5 rounded flex-shrink-0">
            {dias}d
          </span>
        </div>
      </div>

      {/* Área de la línea de tiempo */}
      <div className={`flex-1 relative ${fitMode ? 'min-h-[64px]' : 'min-h-[76px]'} flex items-center`}>
        {/* Guías de mes */}
        {months.map((m) => (
          <div
            key={m.key}
            className="absolute top-0 bottom-0 border-r border-slate-200/70 last:border-0 pointer-events-none"
            style={{ left: `${m.left}%`, width: `${m.width}%` }}
          />
        ))}
        {/* Guías de semana */}
        {weekTicks.map((wk) => (
          <div
            key={wk.key}
            className="absolute top-0 bottom-0 border-l border-dashed border-slate-200/55 pointer-events-none"
            style={{ left: `${wk.left}%` }}
          />
        ))}
        {/* Línea de HOY */}
        {todayPct !== null && (
          <div
            className="absolute top-0 bottom-0 w-[2px] bg-rose-500/80 pointer-events-none z-10"
            style={{ left: `${todayPct}%` }}
          />
        )}

        {/* Barra de tarea */}
        <div
          className="absolute h-8 rounded-lg overflow-hidden shadow-sm border transition-all group-hover:shadow-md cursor-pointer"
          style={{
            left: bp.left,
            width: bp.width,
            backgroundColor: `${barColor}28`,
            borderColor: `${barColor}90`,
          }}
          onClick={() => isAdmin && onEdit(t)}
          title={`${t.nombre} (${fmtDateFull(t.fecha_inicio)} → ${fmtDateFull(t.fecha_fin)} · ${dias} días · ${pct}% completado)`}
        >
          {/* Borde izquierdo de acento para que barras al 0% siempre se distingan claramente */}
          <div
            className="absolute left-0 top-0 bottom-0 w-1"
            style={{ backgroundColor: barColor }}
          />
          {/* Relleno de progreso */}
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${pct}%`,
              background: `linear-gradient(90deg, ${barColor}, ${barColor}dd)`,
            }}
          />
          {/* Etiqueta dentro o sobre la barra */}
          {showInsideLabel && (
            <div className="absolute inset-0 flex items-center justify-between px-2.5 gap-2 pointer-events-none">
              <span
                className="text-[11px] font-bold truncate"
                style={{ color: pct >= 55 && textOnDark ? '#ffffff' : '#1e293b' }}
              >
                {t.nombre}
              </span>
              {pct > 0 && (
                <span
                  className="text-[10px] font-black tabular-nums flex-shrink-0"
                  style={{ color: pct >= 85 && textOnDark ? '#ffffff' : '#334155' }}
                >
                  {pct}%
                </span>
              )}
            </div>
          )}
        </div>

        {/* Etiqueta compacta a la derecha para barras muy cortas */}
        {!showInsideLabel && bp.leftPct < 80 && (
          <div
            className="absolute pointer-events-none flex items-center gap-1.5 pl-2"
            style={{ left: `calc(${bp.left} + ${bp.width})`, maxWidth: '180px' }}
          >
            <span className="text-[10px] font-bold text-slate-600 truncate">
              {dias}d · {pct}%
            </span>
          </div>
        )}
      </div>

      {/* Columna de progreso + estado */}
      <div className={`${fitMode ? 'w-[68px] sm:w-[76px] px-1.5' : 'w-[92px] px-2.5'} flex-shrink-0 py-2 border-l border-slate-200/80 flex flex-col items-center justify-center gap-1`}>
        <span className="text-xs font-black tabular-nums" style={{ color: pct > 0 ? barColor : '#64748b' }}>
          {pct}%
        </span>
        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${pct}%`, backgroundColor: barColor }}
          />
        </div>
        <span className={`text-[8.5px] font-bold px-1.5 py-0.5 rounded-full border leading-none whitespace-nowrap ${status.cls}`}>
          {fitMode && status.label === 'En progreso' ? 'Activa' : status.label}
        </span>
      </div>

      {/* Columna dedicada de acciones (no tapa barras ni se corta al hacer scroll) */}
      {isAdmin && (
        <div className={`${fitMode ? 'w-[68px] sm:w-[82px] px-1 gap-0.5' : 'w-[100px] px-2 gap-1'} flex-shrink-0 py-2 border-l border-slate-100 flex items-center justify-center flex-wrap`}>
          {onToKanban && (
            <button
              onClick={() => onToKanban(t)}
              title="Enviar al tablero Kanban"
              className="w-6 h-6 rounded-md border border-transparent text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 hover:border-emerald-200 flex items-center justify-center transition-all"
            >
              <ClipboardList size={12} />
            </button>
          )}
          <button
            onClick={() => onEdit(t)}
            title="Editar actividad"
            className="w-6 h-6 rounded-md border border-transparent text-slate-400 hover:text-blue-600 hover:bg-blue-50 hover:border-blue-200 flex items-center justify-center transition-all"
          >
            <Edit2 size={12} />
          </button>
          <button
            onClick={() => onDelete(t.id)}
            title="Eliminar actividad"
            className="w-6 h-6 rounded-md border border-transparent text-slate-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 flex items-center justify-center transition-all"
          >
            <Trash2 size={12} />
          </button>
        </div>
      )}
    </div>
  );
};

// ── Gráfica Gantt ─────────────────────────────────────────────────────────────
const GanttChart = ({ tareas, sortBy, fitMode, isAdmin, onEdit, onDelete, onToKanban }) => {
  const timeline = useMemo(() => computeTimeline(tareas), [tareas]);

  const sorted = useMemo(() => {
    const arr = [...tareas];
    arr.sort((a, b) => {
      if (sortBy === 'area') {
        const areaCmp = (a.area || 'Sin área').localeCompare(b.area || 'Sin área', 'es');
        if (areaCmp !== 0) return areaCmp;
        return a.fecha_inicio.localeCompare(b.fecha_inicio) || a.fecha_fin.localeCompare(b.fecha_fin);
      }
      if (sortBy === 'prioridad') {
        const prioCmp = getPrioridad(b.prioridad).rank - getPrioridad(a.prioridad).rank;
        if (prioCmp !== 0) return prioCmp;
        return a.fecha_inicio.localeCompare(b.fecha_inicio);
      }
      if (sortBy === 'porcentaje') {
        const pctCmp = (Number(a.porcentaje) || 0) - (Number(b.porcentaje) || 0);
        if (pctCmp !== 0) return pctCmp;
        return a.fecha_inicio.localeCompare(b.fecha_inicio);
      }
      if (sortBy === 'orden') {
        return (a.orden ?? 0) - (b.orden ?? 0) || a.fecha_inicio.localeCompare(b.fecha_inicio);
      }
      // Por defecto: orden cronológico estricto por fecha de inicio
      return (
        a.fecha_inicio.localeCompare(b.fecha_inicio) ||
        a.fecha_fin.localeCompare(b.fecha_fin) ||
        (a.area || '').localeCompare(b.area || '', 'es') ||
        (a.orden ?? 0) - (b.orden ?? 0)
      );
    });
    return arr;
  }, [tareas, sortBy]);

  const groupedSections = useMemo(() => {
    if (sortBy !== 'area') return [{ key: 'all', label: null, items: sorted }];
    const map = new Map();
    sorted.forEach(t => {
      const k = t.area || 'Sin área';
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(t);
    });
    return [...map.entries()].map(([label, items]) => ({ key: label, label, items }));
  }, [sorted, sortBy]);

  if (!timeline) return null;

  const months    = getMonthCols(timeline);
  const weekTicks = getWeekTicks(timeline);
  const todayPct  = getTodayPct(timeline);
  const minChartWidth = fitMode ? 0 : Math.max(940, Math.min(1800, 520 + timeline.totalDays * 14));

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white">
      <div style={minChartWidth ? { minWidth: minChartWidth } : { width: '100%' }}>
        {/* Encabezado de columnas y escala temporal */}
        <div className="flex bg-slate-50 border-b border-slate-200 sticky top-0 z-20">
          <div className={`${fitMode ? 'w-[190px] sm:w-[220px] lg:w-[260px] px-3' : 'w-[280px] sm:w-[300px] px-4 sticky left-0 z-30'} flex-shrink-0 py-2.5 border-r border-slate-200/80 flex items-center justify-between bg-slate-50`}>
            <span className="text-[10.5px] font-extrabold text-slate-500 uppercase tracking-wider">Actividad</span>
            <span className="text-[10px] font-bold text-slate-400 tabular-nums">{sorted.length}</span>
          </div>

          <div className="flex-1 relative min-h-[46px] min-w-[160px]">
            {/* Fila superior: Meses */}
            <div className="relative h-6 border-b border-slate-200/70">
              {months.map((m) => (
                <div
                  key={m.key}
                  className="absolute top-0 bottom-0 flex items-center border-r border-slate-200/80 last:border-0 px-2 overflow-hidden"
                  style={{ left: `${m.left}%`, width: `${m.width}%` }}
                >
                  <span className="text-[10.5px] font-extrabold text-slate-700 capitalize truncate">{m.label}</span>
                </div>
              ))}
            </div>
            {/* Fila inferior: Marcas de día/semana */}
            <div className="relative h-5">
              {weekTicks.map((wk) => (
                <div
                  key={wk.key}
                  className="absolute top-0 bottom-0 flex items-center border-l border-slate-200/80 pl-1"
                  style={{ left: `${wk.left}%` }}
                >
                  <span className="text-[9px] font-bold text-slate-400 tabular-nums">{wk.label}</span>
                </div>
              ))}
              {todayPct !== null && (
                <div
                  className="absolute top-0.5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-rose-500 text-white text-[8px] font-black uppercase tracking-wide shadow-sm z-10"
                  style={{ left: `${todayPct}%` }}
                >
                  Hoy
                </div>
              )}
            </div>
          </div>

          <div className={`${fitMode ? 'w-[68px] sm:w-[76px] px-1' : 'w-[92px] px-2'} flex-shrink-0 py-2.5 border-l border-slate-200/80 flex items-center justify-center`}>
            <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Avance</span>
          </div>

          {isAdmin && (
            <div className={`${fitMode ? 'w-[68px] sm:w-[82px] px-1' : 'w-[100px] px-2'} flex-shrink-0 py-2.5 border-l border-slate-200/80 flex items-center justify-center`}>
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">{fitMode ? 'Acc.' : 'Acciones'}</span>
            </div>
          )}
        </div>

        {/* Filas agrupadas o cronológicas */}
        {groupedSections.map(section => (
          <div key={section.key}>
            {section.label && (
              <div className="flex items-center gap-2 px-4 py-2 bg-slate-100/80 border-b border-slate-200/70">
                <Layers size={12} className="text-slate-500" />
                <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">{section.label}</span>
                <span className="text-[10px] font-bold text-slate-500 bg-white border border-slate-200 px-1.5 py-0.5 rounded-full">
                  {section.items.length}
                </span>
                <span className="ml-auto text-[10px] font-semibold text-slate-500 tabular-nums">
                  Promedio: {Math.round(section.items.reduce((s, t) => s + (Number(t.porcentaje) || 0), 0) / section.items.length)}%
                </span>
              </div>
            )}
            {section.items.map((t, idx) => (
              <GanttRow
                key={t.id}
                t={t}
                idx={idx}
                timeline={timeline}
                months={months}
                weekTicks={weekTicks}
                todayPct={todayPct}
                fitMode={fitMode}
                isAdmin={isAdmin}
                onEdit={onEdit}
                onDelete={onDelete}
                onToKanban={onToKanban}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

// ── Componente principal ──────────────────────────────────────────────────────
export default function GanttSection({ currentUser }) {
  const [proyectos,     setProyectos]     = useState([]);
  const [selectedId,    setSelectedId]    = useState(null);
  const [tareas,        setTareas]        = useState([]);
  const [usuarios,      setUsuarios]      = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [loadingTareas, setLoadingTareas] = useState(false);
  const [error,         setError]         = useState('');
  const [successMsg,    setSuccessMsg]    = useState('');
  const [proyectoModal, setProyectoModal] = useState(null);
  const [tareaModal,    setTareaModal]    = useState(null);
  const [confirmDel,    setConfirmDel]    = useState(null);

  // Orden y filtros de visualización
  const [sortBy,          setSortBy]          = useState('fecha_inicio');
  const [filterArea,      setFilterArea]      = useState('todas');
  const [filterPrioridad, setFilterPrioridad] = useState('todas');
  const [searchQuery,     setSearchQuery]     = useState('');
  const [fitMode,         setFitMode]         = useState(true);

  const isAdmin = (currentUser?.nivel ?? 0) >= 2;

  useEffect(() => {
    Promise.all([
      apiGetGanttProyectos(),
      isAdmin ? apiGetUsers().catch(() => []) : Promise.resolve([]),
    ])
      .then(([projs, users]) => {
        setProyectos(projs || []);
        if (projs?.length) setSelectedId(projs[0].id);
        setUsuarios(users || []);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [isAdmin]);

  useEffect(() => {
    if (!selectedId) {
      setTareas([]);
      return;
    }
    setLoadingTareas(true);
    setFilterArea('todas');
    setFilterPrioridad('todas');
    setSearchQuery('');
    apiGetGanttTareas(selectedId)
      .then(data => setTareas(data || []))
      .catch(e => setError(e.message))
      .finally(() => setLoadingTareas(false));
  }, [selectedId]);

  const selectedProyecto = proyectos.find(p => p.id === selectedId);

  const areasDisponibles = useMemo(() => {
    return [...new Set(tareas.map(t => t.area).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  }, [tareas]);

  const tareasFiltradas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tareas.filter(t => {
      if (filterArea !== 'todas' && (t.area || '') !== filterArea) return false;
      if (filterPrioridad !== 'todas' && String(t.prioridad || '').toLowerCase() !== filterPrioridad) return false;
      if (q) {
        const hay = `${t.nombre || ''} ${t.responsable || ''} ${t.area || ''} ${t.descripcion || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tareas, filterArea, filterPrioridad, searchQuery]);

  const stats = useMemo(() => {
    if (!tareas.length) return { total: 0, avgPct: 0, completadas: 0, atrasadas: 0, rango: '—', responsables: [] };
    const avgPct = Math.round(tareas.reduce((s, t) => s + (Number(t.porcentaje) || 0), 0) / tareas.length);
    const completadas = tareas.filter(t => (Number(t.porcentaje) || 0) >= 100).length;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const atrasadas = tareas.filter(t => {
      const endTs = parseDate(t.fecha_fin).getTime();
      return (Number(t.porcentaje) || 0) < 100 && !Number.isNaN(endTs) && endTs < todayStart;
    }).length;
    const tl = computeTimeline(tareas);
    const rango = tl ? `${fmtDateShort(new Date(tl.rawMin).toISOString().slice(0, 10))} – ${fmtDateFull(new Date(tl.rawMax - DAY_MS).toISOString().slice(0, 10))}` : '—';
    const responsables = [...new Set(tareas.map(t => t.responsable).filter(Boolean))];
    return { total: tareas.length, avgPct, completadas, atrasadas, rango, responsables };
  }, [tareas]);

  const hasActiveFilters = filterArea !== 'todas' || filterPrioridad !== 'todas' || searchQuery.trim() !== '';

  // CRUD proyectos
  const handleSaveProyecto = async (form) => {
    try {
      if (proyectoModal === 'new') {
        const p = await apiCreateGanttProyecto(form);
        setProyectos(prev => [...prev, p]);
        setSelectedId(p.id);
      } else {
        const p = await apiUpdateGanttProyecto(proyectoModal.id, form);
        setProyectos(prev => prev.map(x => x.id === p.id ? p : x));
      }
    } catch (e) { setError(e.message); }
  };

  const handleDeleteProyecto = async (id) => {
    try {
      await apiDeleteGanttProyecto(id);
      const next = proyectos.filter(p => p.id !== id);
      setProyectos(next);
      setSelectedId(next[0]?.id ?? null);
    } catch (e) { setError(e.message); }
    setConfirmDel(null);
  };

  // CRUD tareas + sync a Tareas
  const handleSaveTarea = async (form, crearTarea) => {
    try {
      if (tareaModal === 'new') {
        const t = await apiCreateGanttTarea({ ...form, proyecto_id: selectedId, orden: tareas.length });
        setTareas(prev => [...prev, t]);
        if (crearTarea) {
          await apiCreateTarea(null, {
            titulo:       form.nombre,
            descripcion:  `${form.descripcion || ''}${form.descripcion ? '\n' : ''}[Gantt: ${selectedProyecto?.nombre || ''}]`,
            prioridad:    form.prioridad || 'media',
            estado:       'pendiente',
            grupo:        form.area || 'Operaciones',
            asignado_a:   form.responsable || null,
            fecha_limite: form.fecha_fin || null,
          }).catch(e => setError('Tarea creada en Gantt, pero no se pudo crear en Tareas: ' + e.message));
        }
      } else {
        const t = await apiUpdateGanttTarea(tareaModal.id, form);
        setTareas(prev => prev.map(x => x.id === t.id ? t : x));
      }
    } catch (e) { setError(e.message); }
  };

  const handleDeleteTarea = async (id) => {
    try {
      await apiDeleteGanttTarea(id);
      setTareas(prev => prev.filter(t => t.id !== id));
    } catch (e) { setError(e.message); }
    setConfirmDel(null);
  };

  const handleToKanban = async (tarea) => {
    try {
      await apiCreateTarea(null, {
        titulo:       tarea.nombre,
        descripcion:  [tarea.descripcion, `[Gantt: ${selectedProyecto?.nombre || ''}]`].filter(Boolean).join('\n'),
        prioridad:    tarea.prioridad || 'media',
        estado:       'pendiente',
        grupo:        tarea.area || 'Operaciones',
        asignado_a:   tarea.responsable || null,
        fecha_limite: tarea.fecha_fin   || null,
      });
      setSuccessMsg(`"${tarea.nombre}" enviada al Kanban`);
      setTimeout(() => setSuccessMsg(''), 3000);
    } catch (e) {
      setError('No se pudo crear la tarea: ' + e.message);
    }
  };

  return (
    <div className="space-y-5">
      {proyectoModal && (
        <ProyectoModal
          initial={proyectoModal === 'new' ? null : proyectoModal}
          onSave={handleSaveProyecto}
          onClose={() => setProyectoModal(null)}
        />
      )}
      {tareaModal && (
        <TareaModal
          initial={tareaModal === 'new' ? null : tareaModal}
          proyectoColor={selectedProyecto?.color}
          proyectoNombre={selectedProyecto?.nombre}
          usuarios={usuarios}
          areasExistentes={areasDisponibles}
          onSave={handleSaveTarea}
          onClose={() => setTareaModal(null)}
        />
      )}
      {confirmDel && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setConfirmDel(null)} />
          <div className="relative bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm z-10 text-center">
            <div className="w-12 h-12 rounded-2xl bg-red-50 flex items-center justify-center mx-auto mb-3">
              <Trash2 size={22} className="text-red-500" />
            </div>
            <p className="font-extrabold text-slate-800 mb-1">
              ¿Eliminar {confirmDel.type === 'proyecto' ? 'diagrama' : 'actividad'}?
            </p>
            <p className="text-sm text-slate-500 mb-5">
              {confirmDel.type === 'proyecto'
                ? 'Se eliminarán todas las actividades de este cronograma.'
                : 'Esta acción no se puede deshacer.'}
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setConfirmDel(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                onClick={() => confirmDel.type === 'proyecto' ? handleDeleteProyecto(confirmDel.id) : handleDeleteTarea(confirmDel.id)}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Diagramas de Gantt</h1>
          <p className="text-slate-500 text-sm mt-0.5">Cronogramas ordenados por fecha, área y prioridad</p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setProyectoModal('new')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold shadow-md shadow-blue-200/70 hover:bg-blue-700 transition-all"
          >
            <Plus size={16} /> Nuevo Diagrama
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm font-semibold">
          <AlertCircle size={16} className="flex-shrink-0" />
          <span className="flex-1">{error}</span>
          <button onClick={() => setError('')} className="p-1 hover:bg-red-100 rounded-lg"><X size={14} /></button>
        </div>
      )}

      {successMsg && (
        <div className="fixed bottom-6 right-6 z-[600] flex items-center gap-3 bg-emerald-600 text-white px-5 py-3.5 rounded-2xl shadow-xl">
          <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
            <Check size={14} className="text-white" strokeWidth={3} />
          </div>
          <p className="font-bold text-sm">{successMsg}</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-48 bg-white rounded-2xl border border-slate-100 text-slate-400">
          <div className="w-6 h-6 border-2 border-slate-200 border-t-blue-500 rounded-full animate-spin mr-3" />
          Cargando proyectos...
        </div>
      ) : proyectos.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-slate-100 text-slate-400">
          <GanttChartSquare size={48} className="mx-auto mb-4 text-slate-200" strokeWidth={1.5} />
          <p className="font-bold text-slate-600">No hay diagramas de Gantt</p>
          <p className="text-sm mt-1">Crea el primero con el botón superior</p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Selector de proyectos */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {proyectos.map(p => {
              const active = selectedId === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-all border ${
                    active
                      ? 'text-white shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                  style={active ? { background: p.color, borderColor: p.color } : {}}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ background: active ? 'rgba(255,255,255,0.9)' : p.color }}
                  />
                  {p.nombre}
                </button>
              );
            })}
          </div>

          {selectedProyecto && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
              {/* Encabezado del proyecto */}
              <div
                className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-6 py-4 border-b border-slate-100"
                style={{ borderLeftWidth: 4, borderLeftColor: selectedProyecto.color }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="font-black text-slate-900 text-lg leading-tight">{selectedProyecto.nombre}</h2>
                    {tareas.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                        <CalendarRange size={11} />
                        {stats.rango}
                      </span>
                    )}
                  </div>
                  {selectedProyecto.descripcion && (
                    <p className="text-sm text-slate-500 mt-1">{selectedProyecto.descripcion}</p>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => setTareaModal('new')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white shadow-sm hover:opacity-95 transition-all"
                      style={{ background: selectedProyecto.color }}
                    >
                      <Plus size={15} /> Nueva actividad
                    </button>
                    <button
                      onClick={() => setProyectoModal(selectedProyecto)}
                      title="Editar proyecto"
                      className="p-2 rounded-xl border border-slate-200 bg-white hover:border-blue-300 hover:bg-blue-50 transition-all"
                    >
                      <Edit2 size={15} className="text-slate-500" />
                    </button>
                    <button
                      onClick={() => setConfirmDel({ type: 'proyecto', id: selectedProyecto.id })}
                      title="Eliminar proyecto"
                      className="p-2 rounded-xl border border-slate-200 bg-white hover:border-red-300 hover:bg-red-50 transition-all"
                    >
                      <Trash2 size={15} className="text-slate-500" />
                    </button>
                  </div>
                )}
              </div>

              {/* Resumen KPI compacto */}
              {tareas.length > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-6 py-4 bg-slate-50/70 border-b border-slate-100">
                  <div className="bg-white rounded-xl border border-slate-200/70 px-3.5 py-2.5 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                      <Layers size={15} className="text-blue-600" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Actividades</p>
                      <p className="text-lg font-black text-slate-800 leading-tight tabular-nums">{stats.total}</p>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/70 px-3.5 py-2.5 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center flex-shrink-0">
                      <CheckCircle2 size={15} className="text-emerald-600" />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Completadas</p>
                      <p className="text-lg font-black text-slate-800 leading-tight tabular-nums">
                        {stats.completadas}<span className="text-xs font-bold text-slate-400">/{stats.total}</span>
                      </p>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/70 px-3.5 py-2.5">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Avance promedio</p>
                      <span className="text-sm font-black tabular-nums" style={{ color: selectedProyecto.color }}>{stats.avgPct}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${stats.avgPct}%`, backgroundColor: selectedProyecto.color }}
                      />
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200/70 px-3.5 py-2.5 flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${stats.atrasadas > 0 ? 'bg-red-50' : 'bg-slate-100'}`}>
                      <Clock size={15} className={stats.atrasadas > 0 ? 'text-red-500' : 'text-slate-400'} />
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Atrasadas</p>
                      <p className={`text-lg font-black leading-tight tabular-nums ${stats.atrasadas > 0 ? 'text-red-600' : 'text-slate-800'}`}>
                        {stats.atrasadas}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Barra de controles: Orden y filtros */}
              {tareas.length > 0 && (
                <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex flex-wrap items-center gap-2 bg-white">
                  <div className="relative flex-1 min-w-[170px]">
                    <Filter size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Buscar actividad o responsable..."
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:bg-white focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <ArrowUpDown size={13} className="text-slate-400 flex-shrink-0" />
                    <select
                      value={sortBy}
                      onChange={e => setSortBy(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-blue-400 cursor-pointer"
                    >
                      {SORT_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>

                  {areasDisponibles.length > 0 && (
                    <select
                      value={filterArea}
                      onChange={e => setFilterArea(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-blue-400 cursor-pointer"
                    >
                      <option value="todas">Todas las áreas</option>
                      {areasDisponibles.map(a => <option key={a} value={a}>{a}</option>)}
                    </select>
                  )}

                  <select
                    value={filterPrioridad}
                    onChange={e => setFilterPrioridad(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-blue-400 cursor-pointer"
                  >
                    <option value="todas">Prioridad: Todas</option>
                    {PRIORIDADES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>

                  <div className="flex items-center gap-2 ml-auto">
                    <div className="inline-flex bg-slate-100 rounded-lg p-0.5 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setFitMode(true)}
                        title="Ajustar toda la gráfica al ancho de pantalla"
                        className={`px-2 py-1 rounded-md transition-all whitespace-nowrap ${fitMode ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        Ajustar
                      </button>
                      <button
                        type="button"
                        onClick={() => setFitMode(false)}
                        title="Expandir línea de tiempo con mayor detalle"
                        className={`px-2 py-1 rounded-md transition-all whitespace-nowrap ${!fitMode ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                      >
                        Expandir
                      </button>
                    </div>
                    {hasActiveFilters && (
                      <button
                        onClick={() => { setFilterArea('todas'); setFilterPrioridad('todas'); setSearchQuery(''); }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                      >
                        <RotateCcw size={12} /> Limpiar
                      </button>
                    )}
                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                      {tareasFiltradas.length}/{tareas.length}
                    </span>
                  </div>
                </div>
              )}

              {/* Gráfica */}
              <div className="p-4 sm:p-5">
                {loadingTareas ? (
                  <div className="flex items-center justify-center h-36 text-slate-400">
                    <div className="w-5 h-5 border-2 border-slate-200 border-t-blue-500 rounded-full animate-spin mr-2" />
                    Cargando actividades...
                  </div>
                ) : tareas.length === 0 ? (
                  <div className="text-center py-16 text-slate-400">
                    <CalendarRange size={36} className="mx-auto mb-3 text-slate-200" strokeWidth={1.5} />
                    <p className="font-bold text-slate-600">Sin actividades en este diagrama</p>
                    {isAdmin && <p className="text-sm mt-1">Usa "Nueva actividad" para comenzar el cronograma</p>}
                  </div>
                ) : tareasFiltradas.length === 0 ? (
                  <div className="text-center py-14 text-slate-400">
                    <Filter size={32} className="mx-auto mb-2 text-slate-200" strokeWidth={1.5} />
                    <p className="font-bold text-slate-600">Ninguna actividad coincide con los filtros</p>
                    <button
                      onClick={() => { setFilterArea('todas'); setFilterPrioridad('todas'); setSearchQuery(''); }}
                      className="mt-3 px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                    >
                      Mostrar todas
                    </button>
                  </div>
                ) : (
                  <GanttChart
                    tareas={tareasFiltradas}
                    sortBy={sortBy}
                    fitMode={fitMode}
                    isAdmin={isAdmin}
                    onEdit={t => setTareaModal(t)}
                    onDelete={id => setConfirmDel({ type: 'tarea', id })}
                    onToKanban={handleToKanban}
                  />
                )}
              </div>

              {/* Pie con responsables */}
              {stats.responsables.length > 0 && (
                <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/50 flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-1">
                    <User size={11} /> Responsables:
                  </span>
                  {stats.responsables.map(r => (
                    <span
                      key={r}
                      className="text-[11px] font-semibold text-slate-600 bg-white border border-slate-200/80 px-2.5 py-0.5 rounded-full"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
