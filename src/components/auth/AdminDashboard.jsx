import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Users, User, Building2, LayoutGrid, LogOut, Trash2, Shield,
  ChevronRight, ChevronDown, GraduationCap, Leaf, Cog, FileText,
  ClipboardList, Plus, X, BarChart3, Eye, UserCog, Crown, Menu, LogIn,
  MessageSquare, CheckCheck, ListChecks, Home, ChevronLeft, Hammer, GanttChartSquare,
  KeyRound, Lock, CheckCircle, AlertCircle, EyeOff, Search,
  RotateCcw, AlertTriangle, Clock, UserX, ShieldCheck, Star, Megaphone,
  Activity, Zap, Boxes, FolderDown, CalendarCheck, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { companiesData } from '../../data/companies';
import { fmtDate, uid } from '../../utils/formatters';
import { authHeaders, apiGetMensajes, apiMarkMensajeLeido, apiDeleteMensaje, apiAdminChangePassword, apiGetDeletedUsers, apiRestoreUser, apiPermanentDeleteUser } from '../../utils/api';
import TareasSection from '../admin/TareasSection';
import TrabajosSection from '../admin/TrabajosSection';
import CotizacionesComplexSection from '../admin/CotizacionesComplexSection';
import GanttSection from '../admin/GanttSection';
import ProfileSection from '../shared/ProfileSection';
import EncuestasSection from '../admin/EncuestasSection';
import AnunciosSection from '../admin/AnunciosSection';
import TutorialesSection from '../admin/TutorialesSection';
import ReportesPuestaTierraSection from '../admin/ReportesPuestaTierraSection';
import DictaminacionSection from '../admin/DictaminacionSection';
import PruebaAislamientoSection from '../admin/PruebaAislamientoSection';
import InventarioSection from '../admin/InventarioSection';
import FormatosSection from '../admin/FormatosSection';
import AsistenciasSection from '../admin/AsistenciasSection';

/* ─── Status maps ─── */

const STATUS_DICTAMEN = {
  en_proceso: { label: 'En proceso', cls: 'bg-blue-100  text-blue-700'  },
  completado: { label: 'Completado', cls: 'bg-green-100 text-green-700' },
  rechazado:  { label: 'Rechazado',  cls: 'bg-red-100   text-red-700'   },
};

/* ─── Section configs ─── */
const DICTAMEN_FORM_FIELDS = [
  { name: 'cliente',     label: 'Cliente',               placeholder: 'Nombre del cliente' },
  { name: 'empresa',     label: 'Empresa ECG',            type: 'select', options: companiesData.map(c => ({ value: c.name, label: c.name })), default: companiesData[0].name },
  { name: 'tipo',        label: 'Tipo de dictamen',       type: 'select', options: ['Gestión Ambiental','Seguridad e Higiene','Instalación Eléctrica','Eficiencia Energética','Calidad de Energía','Cumplimiento NOM','Otro'].map(t => ({ value: t, label: t })), default: 'Gestión Ambiental' },
  { name: 'folio',       label: 'Folio / Referencia',     placeholder: 'Ej. DICT-2026-001' },
  { name: 'estado',      label: 'Estado',                 type: 'select', options: Object.entries(STATUS_DICTAMEN).map(([k, v]) => ({ value: k, label: v.label })), default: 'en_proceso' },
  { name: 'descripcion', label: 'Descripción',            type: 'textarea', placeholder: 'Detalles del dictamen...' },
  { name: 'resultado',   label: 'Resultado / Conclusión', type: 'textarea', placeholder: 'Conclusiones del dictamen...' },
];

const DICTAMEN_DETAIL_FIELDS = [
  { name: 'cliente',     label: 'Cliente'     },
  { name: 'empresa',     label: 'Empresa'     },
  { name: 'tipo',        label: 'Tipo'        },
  { name: 'folio',       label: 'Folio'       },
  { name: 'estado',      label: 'Estado'      },
  { name: 'descripcion', label: 'Descripción' },
  { name: 'resultado',   label: 'Resultado'   },
];

const DICTAMEN_TABLE_COLS = [
  { key: 'cliente', label: 'Cliente', render: v => <span className="font-semibold text-slate-800">{v}</span> },
  { key: 'tipo',    label: 'Tipo'   },
  { key: 'folio',   label: 'Folio',  render: v => <span className="font-mono text-slate-600 text-xs">{v || '—'}</span> },
];

/* ─── FormModal ─── */
const FormModal = ({ title, fields, onSave, onClose }) => {
  const [data, setData] = useState(Object.fromEntries(fields.map(f => [f.name, f.default || ''])));
  const set = (k, v) => setData(d => ({ ...d, [k]: v }));

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg z-10">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
          <h3 className="font-extrabold text-slate-800">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors"><X size={16} className="text-slate-500" /></button>
        </div>
        <div className="px-6 py-5 space-y-4 max-h-[60vh] overflow-y-auto">
          {fields.map(f => (
            <div key={f.name}>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">{f.label}</label>
              {f.type === 'select' ? (
                <select value={data[f.name]} onChange={e => set(f.name, e.target.value)} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-medium focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
                  {f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea value={data[f.name]} onChange={e => set(f.name, e.target.value)} rows={3} placeholder={f.placeholder} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-medium focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 resize-none placeholder-slate-300" />
              ) : (
                <input type={f.type || 'text'} value={data[f.name]} onChange={e => set(f.name, e.target.value)} placeholder={f.placeholder} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-medium focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 placeholder-slate-300" />
              )}
            </div>
          ))}
        </div>
        <div className="px-6 pb-6 flex gap-3 justify-end border-t border-slate-100 pt-4">
          <button onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50">Cancelar</button>
          <button onClick={() => { onSave(data); onClose(); }} className="px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 text-white text-sm font-bold hover:from-blue-700 hover:to-blue-800 transition-all">Guardar</button>
        </div>
      </div>
    </div>
  );
};

/* ─── DetailModal ─── */
const DetailModal = ({ item, fields, onClose }) => (
  <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
    <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
    <div className="relative bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg z-10">
      <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
        <h3 className="font-extrabold text-slate-800">Detalle</h3>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors"><X size={16} className="text-slate-500" /></button>
      </div>
      <div className="px-6 py-5 space-y-3 max-h-[60vh] overflow-y-auto">
        {fields.map(f => (
          <div key={f.name} className="flex gap-3">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider w-32 flex-shrink-0 pt-0.5">{f.label}</span>
            <span className="text-sm font-semibold text-slate-700 flex-1">{item[f.name] || '—'}</span>
          </div>
        ))}
        <div className="flex gap-3">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider w-32 flex-shrink-0 pt-0.5">Creado</span>
          <span className="text-sm font-semibold text-slate-700">{fmtDate(item.createdAt)}</span>
        </div>
      </div>
    </div>
  </div>
);

/* ─── ItemSection — componente genérico para Cotizaciones y Dictaminación ─── */
const ItemSection = ({ title, subtitle, storageKey, formFields, detailFields, statusEnum, tableColumns, emptyIcon, newLabel, readOnly = false }) => {
  const [items, setItems] = useState(() => JSON.parse(localStorage.getItem(storageKey) || '[]'));
  const [showForm, setShowForm] = useState(false);
  const [viewItem, setViewItem] = useState(null);
  const [confirmDel, setConfirmDel] = useState(null);

  const persist = (updated) => {
    localStorage.setItem(storageKey, JSON.stringify(updated));
    setItems(updated);
  };

  const save = (data) => persist([{ id: uid(), ...data, createdAt: new Date().toISOString() }, ...items]);
  const del = (id) => { persist(items.filter(i => i.id !== id)); setConfirmDel(null); };
  const updateStatus = (id, estado) => persist(items.map(i => i.id === id ? { ...i, estado } : i));

  const counts = Object.fromEntries(Object.keys(statusEnum).map(k => [k, items.filter(i => i.estado === k).length]));

  return (
    <div>
      {showForm && <FormModal title={newLabel} fields={formFields} onSave={save} onClose={() => setShowForm(false)} />}
      {viewItem && <DetailModal item={viewItem} fields={detailFields} onClose={() => setViewItem(null)} />}

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">{title}</h1>
          <p className="text-slate-500 text-sm mt-0.5">{subtitle}</p>
        </div>
        {!readOnly && (
          <button onClick={() => setShowForm(true)} className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold rounded-xl shadow-sm text-sm transition-all">
            <Plus size={16} /> {newLabel}
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        {Object.entries(statusEnum).map(([k, v]) => (
          <div key={k} className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm text-center">
            <p className={`text-xs font-bold uppercase tracking-wider mb-1 px-2 py-0.5 rounded-full inline-block ${v.cls}`}>{v.label}</p>
            <p className="text-3xl font-black text-slate-800 mt-1">{counts[k] || 0}</p>
          </div>
        ))}
      </div>

      {/* Tabla */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-extrabold text-slate-800">Listado</h2>
          <span className="text-xs bg-blue-100 text-blue-700 font-bold px-3 py-1 rounded-full">{items.length} total</span>
        </div>
        {items.length === 0 ? (
          <div className="py-14 text-center text-slate-200 flex flex-col items-center gap-3">
            {emptyIcon}
            <p className="text-slate-400 font-medium">No hay registros aún.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50">
                  {tableColumns.map(col => <th key={col.key} className="px-5 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">{col.label}</th>)}
                  <th className="px-5 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Estado</th>
                  <th className="px-5 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Fecha</th>
                  <th className="px-5 py-3 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {items.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                    {tableColumns.map(col => (
                      <td key={col.key} className="px-5 py-3.5 text-sm">
                        {col.render ? col.render(item[col.key]) : <span className="text-slate-500">{item[col.key] || '—'}</span>}
                      </td>
                    ))}
                    <td className="px-5 py-3.5">
                      {readOnly ? (
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${statusEnum[item.estado]?.cls || 'bg-slate-100 text-slate-600'}`}>
                          {statusEnum[item.estado]?.label || item.estado}
                        </span>
                      ) : (
                        <select value={item.estado} onChange={e => updateStatus(item.id, e.target.value)} className={`text-xs font-bold px-2.5 py-1 rounded-full border-0 cursor-pointer focus:outline-none ${statusEnum[item.estado]?.cls || 'bg-slate-100 text-slate-600'}`}>
                          {Object.entries(statusEnum).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </select>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-slate-400 text-sm">{fmtDate(item.createdAt)}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => setViewItem(item)} className="p-1.5 text-slate-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-all"><Eye size={15} /></button>
                        {!readOnly && (confirmDel === item.id ? (
                          <>
                            <button onClick={() => del(item.id)} className="text-xs bg-red-600 text-white font-bold px-2.5 py-1 rounded-lg hover:bg-red-700">Eliminar</button>
                            <button onClick={() => setConfirmDel(null)} className="text-xs bg-slate-100 text-slate-600 font-bold px-2 py-1 rounded-lg">✕</button>
                          </>
                        ) : (
                          <button onClick={() => setConfirmDel(item.id)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"><Trash2 size={15} /></button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* ─── Sección Resumen ─── */

/* Mini gráfica de barras SVG (sin librerías externas) */
const BarChart = ({ data, color = '#6366f1', height = 60 }) => {
  const max = Math.max(...data.map(d => d.value), 1);
  const w = 100 / data.length;
  return (
    <svg viewBox={`0 0 100 ${height}`} className="w-full" preserveAspectRatio="none">
      {data.map((d, i) => {
        const barH = (d.value / max) * (height - 8);
        return (
          <g key={i}>
            <rect
              x={i * w + w * 0.15}
              y={height - barH - 4}
              width={w * 0.7}
              height={barH + 4}
              rx="3"
              fill={color}
              opacity="0.15"
            />
            <rect
              x={i * w + w * 0.15}
              y={height - barH}
              width={w * 0.7}
              height={barH}
              rx="3"
              fill={color}
            />
          </g>
        );
      })}
    </svg>
  );
};

/* Mini gráfica de dona SVG */
const DonutChart = ({ segments, size = 80 }) => {
  const r = 30;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const total = segments.reduce((s, seg) => s + seg.value, 0) || 1;
  let offset = 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f1f5f9" strokeWidth="10" />
      {segments.map((seg, i) => {
        const dash = (seg.value / total) * circumference;
        const gap = circumference - dash;
        const el = (
          <circle
            key={i}
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke={seg.color}
            strokeWidth="10"
            strokeDasharray={`${dash} ${gap}`}
            strokeDashoffset={-offset * circumference / total}
            strokeLinecap="butt"
            style={{ transform: 'rotate(-90deg)', transformOrigin: `${cx}px ${cy}px` }}
          />
        );
        offset += seg.value;
        return el;
      })}
    </svg>
  );
};

/* Tarjeta KPI con mini gráfica */
const KpiCard = ({ label, value, icon, iconBg, iconColor, chartData, chartColor, sub }) => (
  <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm flex flex-col gap-3 hover:shadow-md transition-shadow">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{label}</p>
        <p className="text-3xl font-black text-slate-800 mt-0.5">{value}</p>
        {sub && <p className="text-[11px] text-slate-400 mt-0.5">{sub}</p>}
      </div>
      <div className={`w-11 h-11 rounded-2xl ${iconBg} flex items-center justify-center flex-shrink-0`}>
        <span className={iconColor}>{icon}</span>
      </div>
    </div>
    {chartData && chartData.length > 0 && (
      <div className="h-10 mt-1">
        <BarChart data={chartData} color={chartColor} height={40} />
      </div>
    )}
  </div>
);

const ResumenSection = ({ onNavigate }) => {
  const [users]      = useState(() => JSON.parse(localStorage.getItem('ecg_users') || '[]'));
  const [cotizRaw]   = useState(() => JSON.parse(localStorage.getItem('ecg_cotizaciones') || '[]'));
  const [tareasRaw]  = useState(() => JSON.parse(localStorage.getItem('ecg_tareas') || '[]'));
  const [encRaw]     = useState(() => JSON.parse(localStorage.getItem('ecg_encuesta_respuestas') || '[]'));
  const [anunRaw]    = useState(() => JSON.parse(localStorage.getItem('ecg_anuncios') || '[]'));
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [usersList, setUsersList] = useState(users);

  const companyIcons = [<GraduationCap size={20} />, <Leaf size={20} />, <Cog size={20} />];

  /* ── Estadísticas derivadas ── */
  const cotizPorEstado = {
    en_proceso: cotizRaw.filter(c => c.estado === 'en_proceso').length,
    aceptada:   cotizRaw.filter(c => c.estado === 'aceptada').length,
    rechazada:  cotizRaw.filter(c => c.estado === 'rechazada').length,
  };
  const tareasPorEstado = {
    pendiente:      tareasRaw.filter(t => t.estado === 'pendiente').length,
    en_desarrollo:  tareasRaw.filter(t => t.estado === 'en_desarrollo').length,
    completado:     tareasRaw.filter(t => t.estado === 'completado').length,
  };
  const anunciosActivos = anunRaw.filter(a => a.publicado).length;

  /* Simulación de barras históricas con los datos reales */
  const barMonths = ['E', 'F', 'M', 'A', 'M', 'J'];
  const makeBars = (total) => barMonths.map((m, i) => ({
    label: m,
  value: i === barMonths.length - 1 ? total : Math.max(0, total - Math.round(Math.random() * 2)),
  }));

  const handleDelete = (id) => {
    const updated = usersList.filter(u => u.id !== id);
    localStorage.setItem('ecg_users', JSON.stringify(updated));
    setUsersList(updated);
    setConfirmDelete(null);
  };

  return (
    <div className="space-y-8">
      {/* ── Encabezado ── */}
      <div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">Panel de Administración</h1>
        <p className="text-slate-500 mt-0.5 text-sm">Resumen general del portal ECG Corporativo</p>
      </div>

      {/* ── ACCESO RÁPIDO A TUTORIALES — primero ── */}
      <div
        onClick={() => onNavigate && onNavigate('tutoriales')}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-pink-500 via-rose-500 to-orange-500 p-6 cursor-pointer group hover:shadow-2xl hover:shadow-pink-200 transition-all duration-300"
      >
        <div className="absolute -top-10 -right-10 w-48 h-48 rounded-full bg-white/10 group-hover:scale-110 transition-transform duration-500" />
        <div className="absolute -bottom-8 -left-8 w-36 h-36 rounded-full bg-white/10 group-hover:scale-110 transition-transform duration-500" />
        <div className="absolute top-4 right-28 w-6 h-6 rounded-full bg-white/20" />
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform duration-300">
              <GraduationCap size={26} className="text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/70">Centro de aprendizaje</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/20 text-white">Nuevo</span>
              </div>
              <h2 className="text-xl font-black text-white">Tutoriales Interactivos</h2>
              <p className="text-white/80 text-xs mt-0.5">Aprende a usar Cotizaciones, Anuncios, Tareas y Encuestas con simuladores paso a paso</p>
            </div>
          </div>
          <div className="flex items-center gap-2 bg-white/20 hover:bg-white/30 backdrop-blur-sm text-white text-sm font-bold px-5 py-3 rounded-2xl transition-all group-hover:translate-x-1 whitespace-nowrap flex-shrink-0">
            Ir a tutoriales <ChevronRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>
        <div className="relative z-10 flex flex-wrap gap-2 mt-5">
          {['📋 Cotizaciones', '📣 Anuncios', '✅ Tareas', '⭐ Encuestas'].map(m => (
            <span key={m} className="text-[11px] font-bold text-white/90 bg-white/20 backdrop-blur-sm px-3 py-1 rounded-full">{m}</span>
          ))}
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Usuarios"      value={usersList.length}  sub="en el sistema"         icon={<Users size={18} />}     iconBg="bg-sky-100"     iconColor="text-sky-600"     chartData={makeBars(usersList.length)}  chartColor="#0ea5e9" />
        <KpiCard label="Cotizaciones"  value={cotizRaw.length}   sub={`${cotizPorEstado.aceptada} aceptadas`} icon={<FileText size={18} />}  iconBg="bg-emerald-100" iconColor="text-emerald-600" chartData={makeBars(cotizRaw.length)}   chartColor="#10b981" />
        <KpiCard label="Tareas"        value={tareasRaw.length}  sub={`${tareasPorEstado.completado} completadas`} icon={<ListChecks size={18} />} iconBg="bg-violet-100"  iconColor="text-violet-600"  chartData={makeBars(tareasRaw.length)}  chartColor="#8b5cf6" />
        <KpiCard label="Encuestas"     value={encRaw.length}     sub="respuestas recibidas"  icon={<Star size={18} />}      iconBg="bg-amber-100"   iconColor="text-amber-600"   chartData={makeBars(encRaw.length)}     chartColor="#f59e0b" />
      </div>

      {/* ── Gráficas 2 × 2 ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

        {/* 1. Cotizaciones por estado — dona */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <h3 className="text-sm font-extrabold text-slate-700 mb-4 flex items-center gap-2">
            <FileText size={15} className="text-emerald-500" /> Cotizaciones por Estado
          </h3>
          <div className="flex items-center gap-5">
            <div className="relative flex-shrink-0">
              <DonutChart size={110} segments={[
                { value: cotizPorEstado.en_proceso || 1, color: '#3b82f6' },
                { value: cotizPorEstado.aceptada   || 0, color: '#10b981' },
                { value: cotizPorEstado.rechazada  || 0, color: '#ef4444' },
              ]} />
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-lg font-black text-slate-800">{cotizRaw.length}</span>
                <span className="text-[9px] text-slate-400 font-semibold">total</span>
              </div>
            </div>
            <div className="space-y-3 flex-1">
              {[
                { label: 'En proceso', value: cotizPorEstado.en_proceso, hex: '#3b82f6', bar: 'bg-blue-500'    },
                { label: 'Aceptadas',  value: cotizPorEstado.aceptada,   hex: '#10b981', bar: 'bg-emerald-500' },
                { label: 'Rechazadas', value: cotizPorEstado.rechazada,  hex: '#ef4444', bar: 'bg-red-500'     },
              ].map(s => (
                <div key={s.label}>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-500 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full" style={{ background: s.hex }} /> {s.label}
                    </span>
                    <span className="font-black text-slate-700">{s.value}</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${s.bar} rounded-full transition-all duration-700`}
                      style={{ width: `${cotizRaw.length ? Math.max((s.value / cotizRaw.length) * 100, s.value > 0 ? 6 : 0) : 0}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 2. Usuarios por Rol — dona */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <h3 className="text-sm font-extrabold text-slate-700 mb-4 flex items-center gap-2">
            <Users size={15} className="text-sky-500" /> Usuarios por Rol
          </h3>
          {(() => {
            const roles = {
              superadmin: usersList.filter(u => (u.nivel ?? u.nivelAcceso) >= 3).length,
              admin:      usersList.filter(u => (u.nivel ?? u.nivelAcceso) === 2).length,
              trabajador: usersList.filter(u => (u.nivel ?? u.nivelAcceso) === 1).length,
              usuario:    usersList.filter(u => !(u.nivel ?? u.nivelAcceso) || (u.nivel ?? u.nivelAcceso) === 0).length,
            };
            const totalU = usersList.length || 1;
            const segs = [
              { label: 'Superadmin', value: roles.superadmin, hex: '#8b5cf6', bar: 'bg-violet-500'  },
              { label: 'Admin',      value: roles.admin,      hex: '#3b82f6', bar: 'bg-blue-500'    },
              { label: 'Trabajador', value: roles.trabajador, hex: '#10b981', bar: 'bg-emerald-500' },
              { label: 'Usuario',    value: roles.usuario,    hex: '#94a3b8', bar: 'bg-slate-400'   },
            ];
            return (
              <div className="flex items-center gap-5">
                <div className="relative flex-shrink-0">
                  <DonutChart size={110} segments={segs.map(s => ({ value: s.value || (usersList.length === 0 ? 1 : 0), color: s.hex }))} />
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-lg font-black text-slate-800">{usersList.length}</span>
                    <span className="text-[9px] text-slate-400 font-semibold">usuarios</span>
                  </div>
                </div>
                <div className="space-y-3 flex-1">
                  {segs.map(s => (
                    <div key={s.label}>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="text-slate-500 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full" style={{ background: s.hex }} /> {s.label}
                        </span>
                        <span className="font-black text-slate-700">{s.value}</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className={`h-full ${s.bar} rounded-full transition-all duration-700`}
                          style={{ width: `${Math.max((s.value / totalU) * 100, s.value > 0 ? 6 : 0)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>

        {/* 3. Tareas por estado — barras verticales + horizontales */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <h3 className="text-sm font-extrabold text-slate-700 mb-4 flex items-center gap-2">
            <ListChecks size={15} className="text-violet-500" /> Tareas por Estado
          </h3>
          <div className="space-y-3">
            {[
              { label: 'Pendientes',    value: tareasPorEstado.pendiente,     hex: '#94a3b8', bar: 'bg-slate-400',   pct: tareasRaw.length ? tareasPorEstado.pendiente / tareasRaw.length * 100 : 0 },
              { label: 'En desarrollo', value: tareasPorEstado.en_desarrollo, hex: '#3b82f6', bar: 'bg-blue-500',    pct: tareasRaw.length ? tareasPorEstado.en_desarrollo / tareasRaw.length * 100 : 0 },
              { label: 'Completadas',   value: tareasPorEstado.completado,    hex: '#10b981', bar: 'bg-emerald-500', pct: tareasRaw.length ? tareasPorEstado.completado / tareasRaw.length * 100 : 0 },
            ].map(s => (
              <div key={s.label}>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ background: s.hex }} /> {s.label}
                  </span>
                  <span className="font-black text-slate-700">{s.value}</span>
                </div>
                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full ${s.bar} rounded-full transition-all duration-700`}
                    style={{ width: `${Math.max(s.pct, s.value > 0 ? 6 : 0)}%` }} />
                </div>
              </div>
            ))}
            {tareasRaw.length === 0 && <p className="text-xs text-slate-400 text-center py-4">Sin tareas registradas aún</p>}
          </div>
          {tareasRaw.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <BarChart data={[
                { value: tareasPorEstado.pendiente },
                { value: tareasPorEstado.en_desarrollo },
                { value: tareasPorEstado.completado },
              ]} color="#8b5cf6" height={50} />
              <div className="flex mt-1">
                {['Pendientes', 'En desarrollo', 'Completadas'].map(l => (
                  <span key={l} className="text-[9px] text-slate-400 flex-1 text-center">{l}</span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 4. Módulos — barras horizontales */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <h3 className="text-sm font-extrabold text-slate-700 mb-4 flex items-center gap-2">
            <Megaphone size={15} className="text-indigo-500" /> Resumen Módulos
          </h3>
          <div className="space-y-3">
            {[
              { label: 'Anuncios activos',    value: anunciosActivos,      total: Math.max(anunRaw.length, 1),  hex: '#6366f1', bar: 'bg-indigo-500'  },
              { label: 'Total anuncios',      value: anunRaw.length,       total: Math.max(anunRaw.length, 5),  hex: '#a5b4fc', bar: 'bg-indigo-300'  },
              { label: 'Respuestas encuesta', value: encRaw.length,        total: Math.max(encRaw.length, 10),  hex: '#f59e0b', bar: 'bg-amber-400'   },
              { label: 'Empresas activas',    value: companiesData.length, total: companiesData.length,         hex: '#10b981', bar: 'bg-emerald-500' },
            ].map(s => (
              <div key={s.label}>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ background: s.hex }} /> {s.label}
                  </span>
                  <span className="font-black text-slate-700">{s.value}</span>
                </div>
                <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full ${s.bar} rounded-full transition-all duration-700`}
                    style={{ width: `${s.total ? Math.max((s.value / s.total) * 100, s.value > 0 ? 6 : 0) : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-slate-100">
            <BarChart data={[
              { value: anunciosActivos },
              { value: anunRaw.length },
              { value: encRaw.length },
              { value: companiesData.length },
            ]} color="#6366f1" height={50} />
            <div className="flex mt-1">
              {['Activos', 'Anuncios', 'Encuestas', 'Empresas'].map(l => (
                <span key={l} className="text-[9px] text-slate-400 flex-1 text-center">{l}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Empresas del Portal ── */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
        <div className="px-6 py-5 border-b border-slate-100">
          <h2 className="text-lg font-extrabold text-slate-800">Empresas del Portal</h2>
        </div>
        <div className="divide-y divide-slate-50">
          {companiesData.map((company, idx) => (
            <div key={company.id} className="flex items-center gap-4 px-6 py-4">
              <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${company.color} flex items-center justify-center text-white flex-shrink-0`}>{companyIcons[idx]}</div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-slate-800 text-sm truncate">{company.name}</p>
                <p className="text-xs text-slate-400 truncate">{company.slogan}</p>
              </div>
              <span className="text-xs bg-green-100 text-green-700 font-bold px-2.5 py-1 rounded-full">Activa</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Usuarios Registrados ── */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-800">Usuarios Registrados</h2>
          <span className="text-xs bg-blue-100 text-blue-700 font-bold px-3 py-1 rounded-full">{usersList.length} total</span>
        </div>
        {usersList.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <Users size={40} className="text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400 font-medium">No hay usuarios registrados aún.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50">
                  <th className="px-6 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Nombre</th>
                  <th className="px-6 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Correo</th>
                  <th className="px-6 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Registro</th>
                  <th className="px-6 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Rol</th>
                  <th className="px-6 py-3 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {usersList.map(user => (
                  <tr key={user.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <span className="text-blue-600 font-black text-sm">{user.name?.charAt(0).toUpperCase()}</span>
                        </div>
                        <span className="font-semibold text-slate-800 text-sm">{user.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-500 font-medium">{user.email}</td>
                    <td className="px-6 py-4 text-sm text-slate-400">{fmtDate(user.createdAt)}</td>
                    <td className="px-6 py-4">
                      <span className="text-xs bg-slate-100 text-slate-600 font-bold px-2.5 py-1 rounded-full capitalize">{user.role || 'user'}</span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {confirmDelete === user.id ? (
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => handleDelete(user.id)} className="text-xs bg-red-600 text-white font-bold px-3 py-1.5 rounded-lg hover:bg-red-700">Confirmar</button>
                          <button onClick={() => setConfirmDelete(null)} className="text-xs bg-slate-100 text-slate-600 font-bold px-3 py-1.5 rounded-lg hover:bg-slate-200">Cancelar</button>
                        </div>
                      ) : (
                        <button onClick={() => setConfirmDelete(user.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all">
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* ─── Gestión de Usuarios (solo superadmin nivel >= 3) ─── */
const NIVEL_LABELS = {
  0: { label: 'Usuario',    cls: 'bg-slate-100  text-slate-600'  },
  1: { label: 'Trabajador', cls: 'bg-green-100  text-green-700'  },
  2: { label: 'Admin',      cls: 'bg-blue-100   text-blue-700'   },
  3: { label: 'Superadmin', cls: 'bg-purple-100 text-purple-700' },
};

/* ─── MensajesSection ─── */
const MensajesSection = ({ isAdmin }) => {
  const [mensajes, setMensajes] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [expanded, setExpanded] = useState(null);

  const fetchMensajes = async () => {
    setLoading(true);
    try { const d = await apiGetMensajes(); setMensajes(d.mensajes || []); }
    catch { /* ignorar */ }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchMensajes(); }, []);

  const handleLeido = async (id) => {
    await apiMarkMensajeLeido(id);
    setMensajes(ms => ms.map(m => m.id === id ? { ...m, leido: true } : m));
  };

  const handleDelete = async (id) => {
    await apiDeleteMensaje(id);
    setMensajes(ms => ms.filter(m => m.id !== id));
    if (expanded === id) setExpanded(null);
  };

  const noLeidos = mensajes.filter(m => !m.leido).length;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-black text-slate-800">Mensajes de Contacto</h1>
        <p className="text-slate-500 mt-1">Formularios enviados desde el portal</p>
      </div>
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <span className="font-bold text-slate-700">
            {loading ? 'Cargando...' : `${mensajes.length} total`}
          </span>
          {noLeidos > 0 && (
            <span className="bg-blue-600 text-white text-xs font-bold px-2.5 py-1 rounded-full">{noLeidos} sin leer</span>
          )}
        </div>
        {!loading && mensajes.length === 0 && (
          <div className="py-16 flex flex-col items-center text-slate-400 gap-3">
            <MessageSquare size={38} />
            <p>No hay mensajes aún.</p>
          </div>
        )}
        <ul className="divide-y divide-slate-100">
          {mensajes.map(m => (
            <li key={m.id} className={`px-6 py-4 ${!m.leido ? 'bg-blue-50/40' : ''}`}>
              <div
                className="flex items-start justify-between gap-4 cursor-pointer"
                onClick={() => { setExpanded(expanded === m.id ? null : m.id); if (!m.leido) handleLeido(m.id); }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    {!m.leido && <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />}
                    <span className="font-semibold text-slate-800 truncate">{m.nombre}</span>
                    <span className="text-slate-400 text-sm truncate">{m.correo}</span>
                    {m.empresa && <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">{m.empresa}</span>}
                  </div>
                  <p className="text-slate-500 text-sm mt-1 truncate">{m.mensaje}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs text-slate-400 hidden sm:block">
                    {new Date(m.created_at).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </span>
                  {m.leido && <CheckCheck size={15} className="text-green-500" />}
                  {isAdmin && (
                    <button onClick={e => { e.stopPropagation(); handleDelete(m.id); }} className="p-1.5 text-slate-300 hover:text-red-500 transition-colors">
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
              {expanded === m.id && (
                <div className="mt-3 pt-3 border-t border-slate-100 text-slate-700 text-sm whitespace-pre-wrap">
                  {m.mensaje}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};

/* ─── ChangePasswordModal (superadmin) ─── */
const pwdRulesCheck = (pwd) => [
  { label: 'Mínimo 6 caracteres',    ok: pwd.length >= 6           },
  { label: 'Al menos una mayúscula', ok: /[A-Z]/.test(pwd)         },
  { label: 'Al menos un número',     ok: /\d/.test(pwd)            },
  { label: 'Al menos un símbolo',    ok: /[^A-Za-z0-9]/.test(pwd) },
];

const pwdStrengthCalc = (pwd) => {
  const score = pwdRulesCheck(pwd).filter(r => r.ok).length;
  if (!pwd)        return null;
  if (score <= 1)  return { label: 'Muy débil', color: 'bg-red-500',    w: 'w-1/4'  };
  if (score === 2) return { label: 'Débil',     color: 'bg-orange-400', w: 'w-2/4'  };
  if (score === 3) return { label: 'Buena',     color: 'bg-yellow-400', w: 'w-3/4'  };
  return             { label: 'Fuerte',     color: 'bg-green-500',  w: 'w-full' };
};

const ChangePasswordModal = ({ user, onClose }) => {
  const [newPwd, setNewPwd]       = useState('');
  const [confirm, setConfirm]     = useState('');
  const [showPwd, setShowPwd]     = useState(false);
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');
  const [success, setSuccess]     = useState(false);
  const strength = useMemo(() => pwdStrengthCalc(newPwd), [newPwd]);
  const rules    = useMemo(() => pwdRulesCheck(newPwd),    [newPwd]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPwd.length < 6)    { setError('La contraseña debe tener al menos 6 caracteres.'); return; }
    if (newPwd !== confirm)   { setError('Las contraseñas no coinciden.'); return; }
    setLoading(true);
    try {
      await apiAdminChangePassword(user.id, newPwd);
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md z-10">
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center">
              <KeyRound size={18} className="text-purple-600" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-800 text-sm">Cambiar Contraseña</h3>
              <p className="text-xs text-slate-400 font-medium">{user.name}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors"><X size={16} className="text-slate-500" /></button>
        </div>

        {success ? (
          <div className="px-6 py-10 text-center">
            <div className="relative w-16 h-16 mx-auto mb-4">
              <div className="absolute inset-0 rounded-full bg-green-100 animate-ping opacity-30" />
              <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center shadow-lg shadow-green-200">
                <CheckCircle size={28} className="text-white" strokeWidth={2.5} />
              </div>
            </div>
            <h4 className="text-lg font-black text-slate-800 mb-1">¡Contraseña actualizada!</h4>
            <p className="text-sm text-slate-400 mb-6">La contraseña de <strong className="text-slate-600">{user.name}</strong> fue cambiada exitosamente.</p>
            <button onClick={onClose} className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 text-white text-sm font-bold hover:from-blue-700 hover:to-blue-800 transition-all">Cerrar</button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
            {error && (
              <div className="flex items-start gap-2.5 rounded-2xl px-4 py-3 text-[13px] font-semibold border bg-red-50 border-red-100 text-red-600">
                <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Nueva contraseña</label>
              <div className="flex items-center gap-3 px-4 py-3 rounded-2xl border-2 border-slate-200 bg-slate-50 focus-within:bg-white focus-within:border-blue-500 focus-within:shadow-[0_0_0_4px_rgba(59,130,246,0.08)] transition-all">
                <Lock size={16} className="text-slate-400 flex-shrink-0" />
                <div className="flex-1 min-w-0 relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={newPwd}
                    onChange={e => { setNewPwd(e.target.value); setError(''); }}
                    placeholder="Mínimo 6 caracteres"
                    required
                    className="w-full bg-transparent text-slate-800 text-sm font-medium placeholder-slate-400 focus:outline-none pr-8"
                  />
                  <button type="button" onClick={() => setShowPwd(p => !p)} className="absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-0.5">
                    {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>
              {newPwd && (
                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all duration-300 ${strength?.color} ${strength?.w}`} />
                    </div>
                    <span className={`text-[11px] font-bold ml-3 w-16 text-right ${strength?.color?.replace('bg-', 'text-')}`}>{strength?.label}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-0.5">
                    {rules.map(r => (
                      <div key={r.label} className={`flex items-center gap-1.5 text-[11px] font-medium ${r.ok ? 'text-green-500' : 'text-slate-400'}`}>
                        <div className={`w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 ${r.ok ? 'bg-green-100' : 'bg-slate-100'}`}>
                          {r.ok ? <CheckCircle size={8} strokeWidth={3} /> : <span className="w-1 h-1 rounded-full bg-slate-300 inline-block" />}
                        </div>
                        {r.label}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Confirmar contraseña</label>
              <div className="flex items-center gap-3 px-4 py-3 rounded-2xl border-2 border-slate-200 bg-slate-50 focus-within:bg-white focus-within:border-blue-500 focus-within:shadow-[0_0_0_4px_rgba(59,130,246,0.08)] transition-all">
                <Lock size={16} className="text-slate-400 flex-shrink-0" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={confirm}
                  onChange={e => { setConfirm(e.target.value); setError(''); }}
                  placeholder="Repite la contraseña"
                  required
                  className="w-full bg-transparent text-slate-800 text-sm font-medium placeholder-slate-400 focus:outline-none"
                />
              </div>
              {confirm && newPwd && (
                <p className={`text-[11px] font-semibold mt-1 pl-1 ${newPwd === confirm ? 'text-green-500' : 'text-red-400'}`}>
                  {newPwd === confirm ? '✓ Las contraseñas coinciden' : '✗ Las contraseñas no coinciden'}
                </p>
              )}
            </div>

            <div className="flex gap-3 justify-end pt-2">
              <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50 transition-colors">Cancelar</button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-purple-700 text-white text-sm font-bold hover:from-purple-700 hover:to-purple-800 transition-all disabled:opacity-50"
              >
                {loading ? (
                  <span className="flex items-center gap-2"><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />Cambiando…</span>
                ) : 'Cambiar Contraseña'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

const GestionUsuariosSection = ({ currentUser, onImpersonate }) => {
  const [users, setUsers]           = useState([]);
  const [loading, setLoading]       = useState(true);
  const [confirmDel, setConfirmDel] = useState(null);
  const [impersonating, setImpersonating] = useState(null);
  const [changePwdUser, setChangePwdUser] = useState(null);

  const fetchUsers = () => {
    setLoading(true);
    fetch('/api/users', { headers: authHeaders(false) })
      .then(r => r.json())
      .then(d => { setUsers(d.users || []); setLoading(false); })
      .catch(() => setLoading(false));
  };

  useEffect(() => { fetchUsers(); }, []);

  const handleDelete = async (id) => {
    await fetch('/api/users', {
      method: 'DELETE',
      headers: authHeaders(),
      body: JSON.stringify({ id }),
    });
    setConfirmDel(null);
    fetchUsers();
  };

  const handleNivel = async (id, nivel) => {
    await fetch('/api/users', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ id, nivel }),
    });
    fetchUsers();
  };

  const handleImpersonate = async (user) => {
    setImpersonating(user.id);
    try {
      const token = currentUser?.sessionToken || JSON.parse(sessionStorage.getItem('ecg_session') || '{}')?.sessionToken;
      const headers = authHeaders();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      const res = await fetch('/api/auth/impersonate?action=impersonate', {
        method: 'POST',
        headers,
        body: JSON.stringify({ adminToken: token, targetUserId: user.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al iniciar sesión como usuario.');
      onImpersonate(data.user);
    } catch (err) {
      alert(err.message || 'Error al iniciar sesión como usuario.');
    } finally {
      setImpersonating(null);
    }
  };

  return (
    <div>
      {changePwdUser && <ChangePasswordModal user={changePwdUser} onClose={() => setChangePwdUser(null)} />}

      <div className="mb-5">
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Gestión de Usuarios</h1>
        <p className="text-slate-500 mt-0.5 text-sm">Administra roles y accesos de todos los usuarios</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-800">Usuarios del Sistema</h2>
          <span className="text-xs bg-purple-100 text-purple-700 font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap">{users.length} total</span>
        </div>

        {loading ? (
          <div className="py-14 text-center text-slate-400">
            <div className="w-8 h-8 border-2 border-slate-200 border-t-blue-500 rounded-full animate-spin mx-auto mb-3" />
            Cargando usuarios…
          </div>
        ) : users.length === 0 ? (
          <div className="py-14 text-center">
            <Users size={40} className="text-slate-200 mx-auto mb-3" />
            <p className="text-slate-400 font-medium">No hay usuarios registrados.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full table-auto">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="px-3 sm:px-4 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Usuario</th>
                  <th className="hidden xl:table-cell px-3 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Correo</th>
                  <th className="px-2 sm:px-3 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Rol</th>
                  <th className="px-3 sm:px-4 py-2.5 text-right text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {users.map(user => {
                  const isSelf = user.id === currentUser.id;
                  const nv = NIVEL_LABELS[user.nivel] ?? NIVEL_LABELS[0];
                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-3 sm:px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center flex-shrink-0">
                            <span className="text-purple-600 font-black text-xs">{user.name?.charAt(0)?.toUpperCase()}</span>
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 text-sm leading-tight truncate max-w-[180px] sm:max-w-[260px]" title={user.name}>
                              {user.name}
                            </p>
                            <p className="xl:hidden text-[11px] text-slate-400 truncate max-w-[180px] sm:max-w-[260px]" title={user.email}>
                              {user.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden xl:table-cell px-3 py-3 text-xs sm:text-sm text-slate-500 font-medium truncate max-w-[260px]" title={user.email}>
                        {user.email}
                      </td>
                      <td className="px-2 sm:px-3 py-3 whitespace-nowrap">
                        {isSelf ? (
                          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${nv.cls}`}>{nv.label} (tú)</span>
                        ) : (
                          <select
                            value={user.nivel}
                            onChange={e => handleNivel(user.id, e.target.value)}
                            className="text-xs font-bold px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer focus:outline-none focus:border-purple-400 bg-slate-50 text-slate-700"
                          >
                            <option value={0}>Usuario</option>
                            <option value={1}>Trabajador</option>
                            <option value={2}>Admin</option>
                            <option value={3}>Superadmin</option>
                          </select>
                        )}
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-right whitespace-nowrap">
                        {isSelf ? (
                          <span className="text-xs text-slate-300 font-medium">—</span>
                        ) : confirmDel === user.id ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button onClick={() => handleDelete(user.id)} className="text-xs bg-red-600 text-white font-bold px-2.5 py-1 rounded-lg hover:bg-red-700">Confirmar</button>
                            <button onClick={() => setConfirmDel(null)} className="text-xs bg-slate-100 text-slate-600 font-bold px-2.5 py-1 rounded-lg">No</button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              onClick={() => setChangePwdUser(user)}
                              title="Cambiar contraseña"
                              className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-all"
                            >
                              <KeyRound size={15} />
                            </button>
                            <button
                              onClick={() => handleImpersonate(user)}
                              disabled={impersonating === user.id}
                              title="Iniciar sesión como este usuario"
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200/60 rounded-lg transition-all disabled:opacity-50"
                            >
                              <LogIn size={13} />
                              <span className="hidden xl:inline">{impersonating === user.id ? 'Entrando…' : 'Iniciar como'}</span>
                            </button>
                            <button
                              onClick={() => setConfirmDel(user.id)}
                              title="Eliminar usuario"
                              className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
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
};

/* ─── RecuperacionCuentasSection (solo superadmin nivel >= 3) ─── */
const RecuperacionCuentasSection = () => {
  const [deletedUsers, setDeletedUsers] = useState([]);
  const [loading, setLoading]           = useState(true);
  const [confirmRestore, setConfirmRestore]     = useState(null);
  const [confirmPermDel, setConfirmPermDel]     = useState(null);
  const [restoring, setRestoring]       = useState(null);
  const [deleting, setDeleting]         = useState(null);
  const [successMsg, setSuccessMsg]     = useState('');
  const [errorMsg, setErrorMsg]         = useState('');

  const fetchDeleted = async () => {
    setLoading(true);
    try {
      const users = await apiGetDeletedUsers();
      setDeletedUsers(users || []);
    } catch (err) {
      setErrorMsg(err.message || 'Error al cargar usuarios eliminados.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDeleted(); }, []);

  const handleRestore = async (id) => {
    setRestoring(id);
    setSuccessMsg('');
    setErrorMsg('');
    try {
      await apiRestoreUser(id);
      setSuccessMsg('Usuario restaurado exitosamente.');
      setConfirmRestore(null);
      fetchDeleted();
    } catch (err) {
      setErrorMsg(err.message || 'Error al restaurar usuario.');
    } finally {
      setRestoring(null);
    }
  };

  const handlePermanentDelete = async (id) => {
    setDeleting(id);
    setSuccessMsg('');
    setErrorMsg('');
    try {
      await apiPermanentDeleteUser(id);
      setSuccessMsg('Usuario eliminado permanentemente.');
      setConfirmPermDel(null);
      fetchDeleted();
    } catch (err) {
      setErrorMsg(err.message || 'Error al eliminar usuario.');
    } finally {
      setDeleting(null);
    }
  };

  const fmtDeletedDate = (dateStr) => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  const timeSinceDeleted = (dateStr) => {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `hace ${mins} min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `hace ${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `hace ${days}d`;
    const months = Math.floor(days / 30);
    return `hace ${months} mes${months > 1 ? 'es' : ''}`;
  };

  return (
    <div>
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-200">
            <RotateCcw size={20} className="text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Recuperación de Cuentas</h1>
            <p className="text-slate-500 text-sm">Restaura cuentas eliminadas o elimínalas permanentemente</p>
          </div>
        </div>
      </div>

      {/* Mensajes de éxito/error */}
      {successMsg && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl px-4 py-3 text-[13px] font-semibold border bg-green-50 border-green-100 text-green-700 animate-fadeIn">
          <CheckCircle size={16} className="flex-shrink-0" />
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg('')} className="ml-auto p-0.5 hover:bg-green-100 rounded transition-colors"><X size={14} /></button>
        </div>
      )}
      {errorMsg && (
        <div className="mb-5 flex items-center gap-2.5 rounded-2xl px-4 py-3 text-[13px] font-semibold border bg-red-50 border-red-100 text-red-600 animate-fadeIn">
          <AlertCircle size={16} className="flex-shrink-0" />
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="ml-auto p-0.5 hover:bg-red-100 rounded transition-colors"><X size={14} /></button>
        </div>
      )}

      {/* Info card */}
      <div className="bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl border border-amber-200/60 p-5 mb-6">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center flex-shrink-0 mt-0.5">
            <ShieldCheck size={16} className="text-amber-600" />
          </div>
          <div>
            <p className="text-sm font-bold text-amber-800 mb-1">Solo para Super Administradores</p>
            <p className="text-xs text-amber-600 leading-relaxed">
              Aquí puedes ver y restaurar las cuentas de usuarios que han sido eliminadas. 
              Al restaurar una cuenta, el usuario recuperará su acceso con el mismo correo y nivel que tenía anteriormente. 
              También puedes eliminar cuentas de forma permanente si ya no son necesarias.
            </p>
          </div>
        </div>
      </div>

      {/* Contador */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Cuentas eliminadas</p>
            <div className="w-9 h-9 rounded-xl bg-red-100 flex items-center justify-center">
              <UserX size={17} className="text-red-500" />
            </div>
          </div>
          <p className="text-4xl font-black text-slate-800">{deletedUsers.length}</p>
          <p className="text-xs text-slate-400 mt-1">disponibles para recuperar</p>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Estado</p>
            <div className="w-9 h-9 rounded-xl bg-green-100 flex items-center justify-center">
              <ShieldCheck size={17} className="text-green-600" />
            </div>
          </div>
          <p className="text-sm font-bold text-green-600 mt-2">
            {deletedUsers.length === 0 ? 'Sin cuentas pendientes' : `${deletedUsers.length} cuenta${deletedUsers.length > 1 ? 's' : ''} por revisar`}
          </p>
          <p className="text-xs text-slate-400 mt-1">eliminación lógica activa</p>
        </div>
      </div>

      {/* Tabla de usuarios eliminados */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-800">Cuentas Eliminadas</h2>
          <button
            onClick={fetchDeleted}
            disabled={loading}
            className="flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600 px-3 py-1.5 rounded-lg hover:bg-blue-50 transition-all disabled:opacity-50"
          >
            <RotateCcw size={13} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400">
            <div className="w-8 h-8 border-2 border-slate-200 border-t-orange-500 rounded-full animate-spin mx-auto mb-3" />
            Cargando cuentas eliminadas…
          </div>
        ) : deletedUsers.length === 0 ? (
          <div className="py-16 text-center">
            <div className="relative w-16 h-16 mx-auto mb-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 flex items-center justify-center">
                <CheckCircle size={28} className="text-green-500" />
              </div>
            </div>
            <p className="text-slate-700 font-bold mb-1">¡Todo en orden!</p>
            <p className="text-slate-400 text-sm font-medium">No hay cuentas eliminadas para recuperar.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50">
                  <th className="px-6 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Usuario</th>
                  <th className="px-6 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Correo</th>
                  <th className="px-6 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Rol</th>
                  <th className="px-6 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Eliminado</th>
                  <th className="px-6 py-3 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {deletedUsers.map(user => {
                  const nv = NIVEL_LABELS[user.nivel] ?? NIVEL_LABELS[0];
                  return (
                    <tr key={user.id} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0 relative">
                            <span className="text-red-500 font-black text-sm">{user.name?.charAt(0)?.toUpperCase()}</span>
                            <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-white flex items-center justify-center">
                              <X size={7} className="text-white" strokeWidth={3} />
                            </span>
                          </div>
                          <div>
                            <span className="font-semibold text-slate-800 text-sm block">{user.name}</span>
                            {user.empresa && <span className="text-[11px] text-slate-400">{user.empresa}</span>}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-500 font-medium">{user.email}</td>
                      <td className="px-6 py-4">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${nv.cls}`}>{nv.label}</span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <Clock size={13} className="text-slate-400" />
                          <div>
                            <p className="text-xs text-slate-600 font-medium">{fmtDeletedDate(user.deleted_at)}</p>
                            <p className="text-[11px] text-slate-400">{timeSinceDeleted(user.deleted_at)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {confirmRestore === user.id ? (
                          <div className="flex items-center justify-end gap-2">
                            <span className="text-[11px] text-slate-400 font-medium mr-1">¿Restaurar?</span>
                            <button
                              onClick={() => handleRestore(user.id)}
                              disabled={restoring === user.id}
                              className="text-xs bg-gradient-to-r from-green-500 to-emerald-600 text-white font-bold px-3 py-1.5 rounded-lg hover:from-green-600 hover:to-emerald-700 transition-all disabled:opacity-50 shadow-sm"
                            >
                              {restoring === user.id ? (
                                <span className="flex items-center gap-1"><span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />…</span>
                              ) : 'Sí, restaurar'}
                            </button>
                            <button onClick={() => setConfirmRestore(null)} className="text-xs bg-slate-100 text-slate-600 font-bold px-2.5 py-1.5 rounded-lg hover:bg-slate-200 transition-colors">Cancelar</button>
                          </div>
                        ) : confirmPermDel === user.id ? (
                          <div className="flex items-center justify-end gap-2">
                            <span className="text-[11px] text-red-500 font-medium mr-1">⚠ Irreversible</span>
                            <button
                              onClick={() => handlePermanentDelete(user.id)}
                              disabled={deleting === user.id}
                              className="text-xs bg-red-600 text-white font-bold px-3 py-1.5 rounded-lg hover:bg-red-700 transition-all disabled:opacity-50"
                            >
                              {deleting === user.id ? (
                                <span className="flex items-center gap-1"><span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" />…</span>
                              ) : 'Eliminar para siempre'}
                            </button>
                            <button onClick={() => setConfirmPermDel(null)} className="text-xs bg-slate-100 text-slate-600 font-bold px-2.5 py-1.5 rounded-lg hover:bg-slate-200 transition-colors">Cancelar</button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => { setConfirmRestore(user.id); setConfirmPermDel(null); }}
                              title="Restaurar cuenta"
                              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-green-600 bg-green-50 hover:bg-green-100 rounded-lg transition-all"
                            >
                              <RotateCcw size={13} />
                              Restaurar
                            </button>
                            <button
                              onClick={() => { setConfirmPermDel(user.id); setConfirmRestore(null); }}
                              title="Eliminar permanentemente"
                              className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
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
};

/* ─── AdminDashboard ─── */
const AdminDashboard = ({ currentUser, onGoToPortal, onLogout, onImpersonate }) => {
  const [activeTab, setActiveTab]   = useState(() => localStorage.getItem('admin_active_tab') || 'resumen');
  const [dictaminacionSubTab, setDictaminacionSubTab] = useState('generales');

  useEffect(() => {
    localStorage.setItem('admin_active_tab', activeTab);
  }, [activeTab]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('admin_sidebar_collapsed') === '1'; } catch { return false; }
  });
  const [collapsedGroups, setCollapsedGroups] = useState(() => {
    try { return JSON.parse(localStorage.getItem('admin_sidebar_collapsed_groups') || '{}'); } catch { return {}; }
  });
  const [navSearch, setNavSearch] = useState('');
  const [tooltip, setTooltip] = useState(null);
  const searchInputRef = useRef(null);
  const [badges, setBadges] = useState({ mensajes: 0, tareas: 0 });

  useEffect(() => {
    try { localStorage.setItem('admin_sidebar_collapsed', sidebarCollapsed ? '1' : '0'); } catch { /* ignorar */ }
    if (!sidebarCollapsed) setTooltip(null);
  }, [sidebarCollapsed]);

  useEffect(() => {
    try { localStorage.setItem('admin_sidebar_collapsed_groups', JSON.stringify(collapsedGroups)); } catch { /* ignorar */ }
  }, [collapsedGroups]);

  // Atajo de teclado Ctrl+B / Cmd+B para contraer o expandir la barra lateral
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        const tag = e.target?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
        e.preventDefault();
        setSidebarCollapsed(prev => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const nivel        = currentUser.nivel ?? 0;
  const isSuperAdmin = nivel >= 3;
  const isAdmin      = nivel >= 2;
  const isTrabajador = nivel >= 1;

  // Evitar quedar en pestañas restringidas al cambiar de cuenta
  useEffect(() => {
    if (activeTab === 'formatos' && !isAdmin) setActiveTab('resumen');
    if ((activeTab === 'usuarios' || activeTab === 'recuperacion') && !isSuperAdmin) setActiveTab('resumen');
  }, [activeTab, isAdmin, isSuperAdmin]);

  // Etiqueta y color del rol en sidebar
  const rolLabel = isSuperAdmin ? 'Superadmin' : isAdmin ? 'Admin' : 'Trabajador';
  const rolColor = isSuperAdmin ? 'text-purple-400' : isAdmin ? 'text-blue-400' : 'text-emerald-400';
  const rolBadgeBg = isSuperAdmin
    ? 'bg-purple-500/15 border-purple-400/25 text-purple-300'
    : isAdmin
      ? 'bg-blue-500/15 border-blue-400/25 text-blue-300'
      : 'bg-emerald-500/15 border-emerald-400/25 text-emerald-300';
  const avatarBg = isSuperAdmin ? 'bg-purple-600' : isAdmin ? 'bg-blue-600' : 'bg-emerald-600';
  // Polling de badges cada 30 segundos
  useEffect(() => {
    const fetchBadges = async () => {
      try {
        const [msgRes, tktRes] = await Promise.all([
          fetch('/api/contacto',  { headers: authHeaders(false) }),
          fetch('/api/tareas',    { headers: authHeaders(false) }),
        ]);
        const [msgData, tktData] = await Promise.all([msgRes.json(), tktRes.json()]);
        setBadges({
          mensajes: (msgData.mensajes || []).filter(m => !m.leido).length,
          tareas:   (tktData.tareas   || []).filter(t => t.estado === 'pendiente').length,
        });
      } catch { /* ignorar */ }
    };
    fetchBadges();
    const interval = setInterval(fetchBadges, 30000);
    return () => clearInterval(interval);
  }, []);

  const navGroups = [
    {
      title: 'General',
      items: [
        { id: 'resumen',       label: 'Resumen',             icon: <BarChart3 size={17} />,        color: 'text-sky-400'     },
      ],
    },
    {
      title: 'Operaciones y Proyectos',
      items: [
        { id: 'cotizaciones',  label: 'Cotizaciones',        icon: <FileText size={17} />,         color: 'text-emerald-400' },
        { id: 'trabajos',      label: 'Trabajos',            icon: <Hammer size={17} />,           color: 'text-orange-400'  },
        { id: 'gantt',         label: 'Cronograma Gantt',    icon: <GanttChartSquare size={17} />, color: 'text-teal-400'    },
        { id: 'tareas',        label: 'Tareas (Kanban)',     icon: <ListChecks size={17} />,       color: 'text-violet-400', badge: badges.tareas },
        { id: 'dictaminacion', label: 'Dictaminación',       icon: <ClipboardList size={17} />,    color: 'text-amber-400'   },
        { id: 'inventario',    label: 'Inventario',          icon: <Boxes size={17} />,            color: 'text-emerald-400' },
      ],
    },
    {
      title: 'Comunicación',
      items: [
        { id: 'mensajes',      label: 'Mensajes',            icon: <MessageSquare size={17} />,    color: 'text-rose-400',   badge: badges.mensajes },
        { id: 'encuestas',     label: 'Encuestas',           icon: <Star size={17} />,             color: 'text-yellow-400'  },
        { id: 'anuncios',      label: 'Anuncios / Pop-ups',  icon: <Megaphone size={17} />,        color: 'text-indigo-400'  },
      ],
    },
    {
      title: 'Recursos y Equipo',
      items: [
        { id: 'asistencias',   label: 'Asistencias',         icon: <CalendarCheck size={17} />,    color: 'text-emerald-400' },
        ...(isAdmin ? [
          { id: 'formatos',    label: 'Formatos',            icon: <FolderDown size={17} />,       color: 'text-sky-400'     },
        ] : []),
        { id: 'tutoriales',    label: 'Tutoriales / Guías',  icon: <GraduationCap size={17} />,    color: 'text-pink-400'    },
      ],
    },
    {
      title: 'Sistema y Cuenta',
      items: [
        ...(isSuperAdmin ? [
          { id: 'usuarios',      label: 'Gestión de Usuarios', icon: <UserCog size={17} />,        color: 'text-purple-400'  },
          { id: 'recuperacion',  label: 'Recuperar Cuentas',   icon: <RotateCcw size={17} />,      color: 'text-amber-400'   },
        ] : []),
        { id: 'perfil',        label: 'Mi Perfil',           icon: <User size={17} />,             color: 'text-cyan-400'    },
      ],
    },
  ];

  const navItems = navGroups.flatMap(g => g.items.map(item => ({ ...item, groupTitle: g.title })));
  const activeNavItem = navItems.find(n => n.id === activeTab);

  // Abrir automáticamente el grupo que contiene la pestaña activa
  useEffect(() => {
    if (activeNavItem?.groupTitle && collapsedGroups[activeNavItem.groupTitle]) {
      setCollapsedGroups(prev => ({ ...prev, [activeNavItem.groupTitle]: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // Filtro de búsqueda en vivo
  const normalizedSearch = navSearch.trim().toLowerCase();
  const filteredNavGroups = useMemo(() => {
    if (!normalizedSearch) return navGroups;
    return navGroups
      .map(group => ({
        ...group,
        items: group.items.filter(item =>
          item.label.toLowerCase().includes(normalizedSearch) ||
          group.title.toLowerCase().includes(normalizedSearch)
        ),
      }))
      .filter(group => group.items.length > 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedSearch, badges.mensajes, badges.tareas, isAdmin, isSuperAdmin]);

  const toggleGroup = (title) => {
    setCollapsedGroups(prev => ({ ...prev, [title]: !prev[title] }));
  };

  const showTooltip = (e, data) => {
    if (!sidebarCollapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
      ...data,
    });
  };

  const hideTooltip = () => setTooltip(null);

  const handleExpandAndSearch = () => {
    setSidebarCollapsed(false);
    setTooltip(null);
    setTimeout(() => searchInputRef.current?.focus(), 220);
  };

  const handleNav = (id) => {
    setActiveTab(id);
    setSidebarOpen(false);
    setTooltip(null);
    // Limpiar badge al entrar a la sección
    if (id === 'mensajes') setBadges(b => ({ ...b, mensajes: 0 }));
    if (id === 'tareas')   setBadges(b => ({ ...b, tareas:   0 }));
  };

  return (
    <div className="min-h-screen bg-slate-50/80">
      {/* Mobile overlay con fade suave */}
      <div
        onClick={() => setSidebarOpen(false)}
        aria-hidden={!sidebarOpen}
        className={`fixed inset-0 bg-slate-950/65 z-40 md:hidden backdrop-blur-sm transition-opacity duration-300 ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 bottom-0 sidebar-ambient-bg border-r border-white/[0.06] flex flex-col z-50 shadow-[8px_0_32px_rgba(2,6,23,0.45)] transition-[width,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } md:translate-x-0 w-64 ${sidebarCollapsed ? 'md:w-[78px]' : 'md:w-64'}`}
      >
        {/* Botón flotante para colapsar/expandir (desktop) */}
        <button
          type="button"
          onClick={() => setSidebarCollapsed(c => !c)}
          title={sidebarCollapsed ? 'Expandir barra (Ctrl+B)' : 'Contraer barra (Ctrl+B)'}
          aria-label={sidebarCollapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
          className="hidden md:flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 border border-white/15 text-slate-400 hover:text-white hover:bg-blue-600 hover:border-blue-400/60 shadow-lg transition-all duration-200 hover:scale-110 active:scale-95 absolute -right-3 top-[60px] z-50"
        >
          {sidebarCollapsed ? <PanelLeftOpen size={12} /> : <PanelLeftClose size={12} />}
        </button>

        {/* Brand */}
        <div className={`pt-5 pb-4 flex items-center border-b border-white/[0.06] transition-all duration-300 ${
          sidebarCollapsed ? 'md:px-0 md:justify-center px-5 justify-between' : 'px-5 justify-between'
        }`}>
          <button
            type="button"
            onClick={() => handleNav('resumen')}
            onMouseEnter={(e) => showTooltip(e, { label: 'ECG Admin', sub: 'Ir al Resumen' })}
            onMouseLeave={hideTooltip}
            className={`flex items-center gap-3 group text-left ${sidebarCollapsed ? 'md:justify-center' : ''}`}
          >
            <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center flex-shrink-0 shadow-[0_6px_20px_rgba(37,99,235,0.45)] ring-1 ring-white/20 transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
              <span className="text-white font-black text-xs tracking-tight">ECG</span>
            </div>
            <div className={`overflow-hidden transition-all duration-200 ${sidebarCollapsed ? 'md:hidden' : 'block'}`}>
              <p className="text-white font-extrabold text-[14px] leading-none tracking-tight">ECG Admin</p>
              <p className="text-slate-400 text-[10px] font-medium mt-1">Panel de Control</p>
            </div>
          </button>
          <button
            onClick={() => setSidebarOpen(false)}
            className="md:hidden p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Cerrar menú"
          >
            <ChevronLeft size={18} />
          </button>
        </div>

        {/* User profile (clickable → Mi Perfil) */}
        <div className={`py-3.5 border-b border-white/[0.06] transition-all duration-300 ${sidebarCollapsed ? 'md:px-2.5 px-3.5' : 'px-3.5'}`}>
          <button
            type="button"
            onClick={() => handleNav('perfil')}
            onMouseEnter={(e) => showTooltip(e, { label: currentUser.name, sub: `${rolLabel} · Ver Perfil` })}
            onMouseLeave={hideTooltip}
            className={`w-full flex items-center gap-3 rounded-xl border transition-all duration-200 group ${
              activeTab === 'perfil'
                ? 'bg-white/[0.09] border-blue-400/35 shadow-sm'
                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.06] hover:border-white/15'
            } ${sidebarCollapsed ? 'md:justify-center md:p-1.5 px-3 py-2.5' : 'px-3 py-2.5'}`}
          >
            <div className="relative flex-shrink-0">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center text-white font-black text-sm overflow-hidden ring-2 ring-white/15 group-hover:ring-blue-400/50 transition-all ${avatarBg}`}>
                {currentUser.avatar_url ? (
                  <img
                    src={currentUser.avatar_url}
                    alt="Avatar"
                    className="w-full h-full object-cover"
                    onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'block'; }}
                  />
                ) : null}
                <span style={{ display: currentUser.avatar_url ? 'none' : 'block' }}>
                  {currentUser.name?.charAt(0)?.toUpperCase()}
                </span>
              </div>
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950" title="En línea" />
            </div>
            <div className={`min-w-0 flex-1 text-left ${sidebarCollapsed ? 'md:hidden' : 'block'}`}>
              <p className="text-white font-bold text-[12.5px] truncate leading-tight group-hover:text-blue-100 transition-colors">
                {currentUser.name}
              </p>
              <span className={`inline-flex items-center mt-1 px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold uppercase tracking-wider leading-none ${rolBadgeBg}`}>
                {rolLabel}
              </span>
            </div>
            <ChevronRight
              size={14}
              className={`text-slate-500 group-hover:text-slate-200 group-hover:translate-x-0.5 transition-all flex-shrink-0 ${sidebarCollapsed ? 'md:hidden' : 'block'}`}
            />
          </button>
        </div>

        {/* Buscador rápido de módulos */}
        <div className={`pt-3 pb-1 transition-all duration-300 ${sidebarCollapsed ? 'md:px-3 px-3.5' : 'px-3.5'}`}>
          {sidebarCollapsed ? (
            <button
              type="button"
              onClick={handleExpandAndSearch}
              onMouseEnter={(e) => showTooltip(e, { label: 'Buscar módulo', sub: 'Expandir y filtrar (Ctrl+B)' })}
              onMouseLeave={hideTooltip}
              className="hidden md:flex w-full h-9 items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] hover:border-white/15 text-slate-400 hover:text-white transition-all active:scale-95"
              aria-label="Buscar módulo"
            >
              <Search size={15} />
            </button>
          ) : null}
          <div className={`relative group ${sidebarCollapsed ? 'md:hidden' : 'block'}`}>
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-blue-400 transition-colors pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={navSearch}
              onChange={(e) => setNavSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setNavSearch(''); }}
              placeholder="Buscar módulo..."
              className="w-full h-9 pl-8 pr-8 rounded-xl bg-white/[0.04] focus:bg-white/[0.07] border border-white/[0.06] focus:border-blue-400/45 text-[12px] text-slate-200 placeholder-slate-500 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/15 transition-all"
            />
            {navSearch && (
              <button
                type="button"
                onClick={() => setNavSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="Limpiar búsqueda"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Nav con grupos colapsables y fade de bordes */}
        <nav className={`flex-1 py-3 overflow-y-auto overflow-x-hidden dark-scrollbar sidebar-scroll-mask space-y-2.5 ${
          sidebarCollapsed ? 'md:px-2 px-3' : 'px-3'
        }`}>
          {filteredNavGroups.length === 0 ? (
            <div className="px-3 py-8 text-center sidebar-item-fade">
              <Search size={22} className="mx-auto text-slate-600 mb-2" />
              <p className="text-xs font-semibold text-slate-400">Sin resultados</p>
              <button
                type="button"
                onClick={() => setNavSearch('')}
                className="mt-2 text-[11px] font-bold text-blue-400 hover:text-blue-300 transition-colors"
              >
                Limpiar búsqueda
              </button>
            </div>
          ) : (
            filteredNavGroups.map((group, gIdx) => {
              const isGroupCollapsed = !normalizedSearch && !sidebarCollapsed && !!collapsedGroups[group.title];
              const groupBadgeTotal = group.items.reduce((sum, it) => sum + (it.badge || 0), 0);

              return (
                <div
                  key={group.title}
                  className="sidebar-item-fade"
                  style={{ animationDelay: `${gIdx * 35}ms` }}
                >
                  {/* Divisor sutil en modo compacto */}
                  {sidebarCollapsed && gIdx > 0 && (
                    <div className="hidden md:block mx-3 my-2 border-t border-white/[0.07]" />
                  )}

                  {/* Encabezado interactivo del grupo */}
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.title)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[10px] font-extrabold text-slate-500 hover:text-slate-300 uppercase tracking-[0.12em] transition-colors group ${
                      sidebarCollapsed ? 'md:hidden' : 'flex'
                    }`}
                  >
                    <span className="truncate">{group.title}</span>
                    <span className="flex items-center gap-1.5">
                      {isGroupCollapsed && groupBadgeTotal > 0 && (
                        <span className="bg-red-500 text-white text-[9px] font-black rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center leading-none">
                          {groupBadgeTotal > 99 ? '99+' : groupBadgeTotal}
                        </span>
                      )}
                      <ChevronDown
                        size={12}
                        className={`text-slate-600 group-hover:text-slate-400 transition-transform duration-200 ${
                          isGroupCollapsed ? '-rotate-90' : 'rotate-0'
                        }`}
                      />
                    </span>
                  </button>

                  {/* Ítems con acordeón animado */}
                  <div className="sidebar-accordion" data-open={String(!isGroupCollapsed)}>
                    <div className="sidebar-accordion-inner space-y-0.5 pt-0.5">
                      {group.items.map(item => {
                        const active = activeTab === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNav(item.id)}
                            onMouseEnter={(e) => showTooltip(e, { label: item.label, sub: group.title, badge: item.badge })}
                            onMouseLeave={hideTooltip}
                            className={`w-full flex items-center rounded-xl text-[13px] font-semibold transition-all duration-200 group relative active:scale-[0.98] ${
                              sidebarCollapsed ? 'md:justify-center md:px-0 md:py-2 px-2.5 py-2 gap-3' : 'px-2.5 py-2 gap-3'
                            } ${
                              active
                                ? 'bg-gradient-to-r from-blue-600/25 via-blue-500/10 to-white/[0.03] text-white ring-1 ring-blue-400/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                                : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]'
                            }`}
                          >
                            {/* Indicador vertical activo con brillo */}
                            {active && (
                              <span className="sidebar-active-pill absolute left-0 top-1/2 w-[3px] h-5 rounded-r-full bg-gradient-to-b from-sky-300 via-blue-400 to-blue-600 shadow-[0_0_12px_rgba(96,165,250,0.85)]" />
                            )}

                            {/* Contenedor de icono */}
                            <span
                              className={`relative flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0 transition-all duration-200 group-hover:scale-105 ${
                                active
                                  ? `bg-white/[0.09] ${item.color} shadow-sm`
                                  : 'bg-white/[0.02] text-slate-500 group-hover:bg-white/[0.06] group-hover:text-slate-200'
                              }`}
                            >
                              {item.icon}
                              {item.badge > 0 && sidebarCollapsed && (
                                <span className="hidden md:flex absolute -top-1 -right-1 items-center justify-center bg-red-500 text-white text-[9px] font-black rounded-full min-w-[15px] h-[15px] px-1 leading-none ring-2 ring-slate-950">
                                  {item.badge > 9 ? '9+' : item.badge}
                                </span>
                              )}
                            </span>

                            {/* Texto del módulo */}
                            <span className={`flex-1 text-left truncate transition-transform duration-200 group-hover:translate-x-0.5 ${
                              sidebarCollapsed ? 'md:hidden' : 'block'
                            }`}>
                              {item.label}
                            </span>

                            {/* Badge numérico expandido */}
                            {item.badge > 0 && (
                              <span className={`relative flex items-center justify-center flex-shrink-0 ${sidebarCollapsed ? 'md:hidden' : 'flex'}`}>
                                <span className="absolute inline-flex w-full h-full rounded-full bg-red-400 opacity-60 animate-ping" />
                                <span className="relative bg-red-500 text-white text-[10px] font-black rounded-full min-w-[19px] h-[19px] px-1.5 flex items-center justify-center leading-none shadow-sm">
                                  {item.badge > 99 ? '99+' : item.badge}
                                </span>
                              </span>
                            )}

                            {/* Punto indicador activo */}
                            {active && !(item.badge > 0) && (
                              <span className={`w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)] flex-shrink-0 ${sidebarCollapsed ? 'md:hidden' : 'block'}`} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </nav>

        {/* Accesos rápidos y Cerrar sesión */}
        <div className={`pt-2.5 pb-4 border-t border-white/[0.06] bg-slate-950/60 backdrop-blur-sm space-y-1.5 transition-all duration-300 ${
          sidebarCollapsed ? 'md:px-2 px-3' : 'px-3'
        }`}>
          <div className={`grid gap-1.5 ${sidebarCollapsed ? 'md:grid-cols-1 grid-cols-2' : 'grid-cols-2'}`}>
            <button
              type="button"
              onClick={() => window.open('/asistencia', '_blank')}
              onMouseEnter={(e) => showTooltip(e, { label: 'Checador (Kiosco)', sub: 'Abrir en nueva pestaña' })}
              onMouseLeave={hideTooltip}
              className={`flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/10 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/20 border border-emerald-500/20 hover:border-emerald-400/40 transition-all duration-200 active:scale-95 text-xs font-bold ${
                sidebarCollapsed ? 'md:h-9 md:px-0 py-2 px-2.5' : 'py-2 px-2.5'
              }`}
              title={sidebarCollapsed ? undefined : 'Abrir Checador en nueva pestaña'}
            >
              <Clock size={14} className="flex-shrink-0" />
              <span className={sidebarCollapsed ? 'md:hidden' : 'inline'}>Checador</span>
            </button>
            <button
              type="button"
              onClick={onGoToPortal}
              onMouseEnter={(e) => showTooltip(e, { label: 'Ver Portal', sub: 'Ir al sitio público' })}
              onMouseLeave={hideTooltip}
              className={`flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/10 border border-white/[0.07] hover:border-white/20 transition-all duration-200 active:scale-95 text-xs font-bold ${
                sidebarCollapsed ? 'md:h-9 md:px-0 py-2 px-2.5' : 'py-2 px-2.5'
              }`}
              title={sidebarCollapsed ? undefined : 'Volver al portal público'}
            >
              <Home size={14} className="flex-shrink-0" />
              <span className={sidebarCollapsed ? 'md:hidden' : 'inline'}>Ver Portal</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onLogout}
            onMouseEnter={(e) => showTooltip(e, { label: 'Cerrar sesión', sub: 'Salir de tu cuenta' })}
            onMouseLeave={hideTooltip}
            className={`w-full flex items-center rounded-xl text-red-400/85 hover:bg-red-500/15 hover:text-red-300 transition-all duration-200 text-[13px] font-semibold group active:scale-[0.98] ${
              sidebarCollapsed ? 'md:justify-center md:h-9 md:px-0 gap-3 px-3 py-2' : 'gap-3 px-3 py-2'
            }`}
          >
            <LogOut size={15} className="flex-shrink-0 group-hover:translate-x-0.5 transition-transform duration-200" />
            <span className={sidebarCollapsed ? 'md:hidden' : 'inline'}>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Tooltip flotante para modo compacto (nunca recortado por overflow) */}
      {sidebarCollapsed && tooltip && (
        <div
          className="hidden md:flex fixed z-[70] pointer-events-none sidebar-tooltip items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-900/95 backdrop-blur-md border border-white/15 shadow-[0_12px_28px_rgba(2,6,23,0.55)]"
          style={{ top: tooltip.top, left: tooltip.left }}
        >
          <span className="absolute -left-1.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-slate-900 border-l border-b border-white/15" />
          <div className="relative">
            <p className="text-xs font-bold text-white whitespace-nowrap leading-tight">{tooltip.label}</p>
            {tooltip.sub && (
              <p className="text-[10px] font-medium text-slate-400 whitespace-nowrap leading-tight mt-0.5">{tooltip.sub}</p>
            )}
          </div>
          {tooltip.badge > 0 && (
            <span className="relative bg-red-500 text-white text-[10px] font-black rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center leading-none">
              {tooltip.badge > 99 ? '99+' : tooltip.badge}
            </span>
          )}
        </div>
      )}

      {/* Mobile top bar */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-30 bg-slate-950 px-4 py-3 flex items-center gap-3 border-b border-white/5">
        <button onClick={() => setSidebarOpen(true)} className="p-1.5 text-slate-400 hover:text-white -ml-1 rounded-lg hover:bg-white/5 transition-colors">
          <Menu size={20} />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-blue-600 flex items-center justify-center">
            <span className="text-white font-black text-[9px]">ECG</span>
          </div>
          <span className="text-white font-extrabold text-base">Admin</span>
        </div>
        <div className="ml-auto">
          <div className={`w-7 h-7 rounded-full flex items-center justify-center text-white font-black text-xs overflow-hidden ${avatarBg}`}>
            {currentUser.avatar_url ? (
              <img src={currentUser.avatar_url} alt="Avatar" className="w-full h-full object-cover" onError={(e) => { e.target.style.display='none'; e.target.nextSibling.style.display='block'; }} />
            ) : null}
            <span style={{ display: currentUser.avatar_url ? 'none' : 'block' }}>
              {currentUser.name?.charAt(0)?.toUpperCase()}
            </span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className={`pt-14 md:pt-0 min-h-screen transition-[margin-left] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        sidebarCollapsed ? 'md:ml-[78px]' : 'md:ml-64'
      }`}>
        {/* Top bar (desktop) */}
        <div className="hidden md:flex items-center gap-4 px-5 lg:px-7 py-3 bg-white/95 backdrop-blur-md border-b border-slate-200/70 sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-semibold">
            {activeNavItem?.groupTitle && (
              <>
                <span className="uppercase tracking-wider text-[11px] text-slate-400">{activeNavItem.groupTitle}</span>
                <ChevronRight size={13} className="text-slate-300" />
              </>
            )}
            <span className="text-sm text-slate-800 font-extrabold">
              {activeNavItem?.label ?? 'Resumen'}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-slate-50 border border-slate-100 text-sm">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-white font-black text-xs overflow-hidden shadow-sm ${avatarBg}`}>
                {currentUser.avatar_url ? (
                  <img src={currentUser.avatar_url} alt="Avatar" className="w-full h-full object-cover" onError={(e) => { e.target.style.display='none'; e.target.nextSibling.style.display='block'; }} />
                ) : null}
                <span style={{ display: currentUser.avatar_url ? 'none' : 'block' }}>
                  {currentUser.name?.charAt(0)?.toUpperCase()}
                </span>
              </div>
              <span className="text-slate-700 font-bold text-xs">{currentUser.name}</span>
              <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white border border-slate-200/70 ${rolColor}`}>{rolLabel}</span>
            </div>
          </div>
        </div>

        <div className="p-3 sm:p-4 lg:p-6">
          {activeTab === 'resumen' && <ResumenSection onNavigate={handleNav} />}
          {activeTab === 'cotizaciones' && (
            <CotizacionesComplexSection currentUser={currentUser} readOnly={!isAdmin} />
          )}
          {activeTab === 'dictaminacion' && (
            <div className="space-y-6">
              {/* Sub-tabs selector for Dictaminación */}
              <div className="flex border-b border-slate-200">
                <button
                  onClick={() => setDictaminacionSubTab('generales')}
                  className={`px-5 py-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2
                    ${dictaminacionSubTab === 'generales'
                      ? 'border-ecg-rojo1 text-ecg-rojo1'
                      : 'border-transparent text-slate-400 hover:text-slate-600'
                    }`}
                >
                  <ClipboardList size={16} />
                  Dictámenes Generales
                </button>
                <button
                  onClick={() => setDictaminacionSubTab('puesta_tierra')}
                  className={`px-5 py-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2
                    ${dictaminacionSubTab === 'puesta_tierra'
                      ? 'border-ecg-rojo1 text-ecg-rojo1'
                      : 'border-transparent text-slate-400 hover:text-slate-600'
                    }`}
                >
                  <Activity size={16} />
                  Medición Puesta a Tierra (REG-ELC-01)
                </button>
                <button
                  onClick={() => setDictaminacionSubTab('prueba_aislamiento')}
                  className={`px-5 py-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2
                    ${dictaminacionSubTab === 'prueba_aislamiento'
                      ? 'border-ecg-rojo1 text-ecg-rojo1'
                      : 'border-transparent text-slate-400 hover:text-slate-600'
                    }`}
                >
                  <Zap size={16} />
                  Prueba de Aislamiento (NFPA 70B)
                </button>
              </div>

              {/* Sub-tab views */}
              {dictaminacionSubTab === 'generales' ? (
                <DictaminacionSection readOnly={!isAdmin} />
              ) : dictaminacionSubTab === 'puesta_tierra' ? (
                <ReportesPuestaTierraSection currentUser={currentUser} readOnly={!isAdmin} />
              ) : (
                <PruebaAislamientoSection readOnly={!isAdmin} />
              )}
            </div>
          )}
          {activeTab === 'trabajos' && (
            <TrabajosSection currentUser={currentUser} />
          )}
          {activeTab === 'inventario' && (
            <InventarioSection currentUser={currentUser} />
          )}
          {activeTab === 'gantt' && (
            <GanttSection currentUser={currentUser} />
          )}
          {activeTab === 'tareas' && (
            <TareasSection currentUser={currentUser} />
          )}
          {activeTab === 'mensajes' && (
            <MensajesSection isAdmin={isAdmin} />
          )}
          {activeTab === 'encuestas' && (
            <EncuestasSection currentUser={currentUser} />
          )}
          {activeTab === 'anuncios' && (
            <AnunciosSection currentUser={currentUser} />
          )}
          {activeTab === 'asistencias' && (
            <AsistenciasSection currentUser={currentUser} />
          )}
          {activeTab === 'formatos' && isAdmin && (
            <FormatosSection currentUser={currentUser} />
          )}
          {activeTab === 'usuarios' && nivel >= 3 && (
            <GestionUsuariosSection currentUser={currentUser} onImpersonate={onImpersonate} />
          )}
          {activeTab === 'recuperacion' && nivel >= 3 && (
            <RecuperacionCuentasSection />
          )}
          {activeTab === 'tutoriales' && (
            <TutorialesSection />
          )}
          {activeTab === 'perfil' && (
            <ProfileSection
              currentUser={currentUser}
              onProfileUpdate={(updated) => {
                try {
                  const session = JSON.parse(localStorage.getItem('ecg_session') || '{}');
                  const newSession = { ...session, ...updated };
                  localStorage.setItem('ecg_session', JSON.stringify(newSession));
                } catch { /* ignorar */ }
              }}
            />
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
