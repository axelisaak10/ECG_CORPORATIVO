import { useState, useEffect, useMemo } from 'react';
import {
  Plus, X, Trash2, Edit2, Download, Search, FileText, CheckCircle2,
  AlertTriangle, Calendar, Activity, FileCheck, Copy, Bookmark, Save
} from 'lucide-react';
import {
  apiGetReportesPuestaTierra,
  apiCreateReportePuestaTierra,
  apiUpdateReportePuestaTierra,
  apiDeleteReportePuestaTierra
} from '../../utils/api';
import { generateReportePuestaTierraPDF } from '../../utils/dictamenPdfGenerator';
import { saveDraft, getDraft, clearDraft, formatDraftTime } from '../../utils/draftStorage';
import WordToolbar from '../shared/WordToolbar';

const DRAFT_KEY = 'puesta_tierra';

const getFechaEsp = (d) => {
  const date = d ? new Date(d) : new Date();
  const months = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
  ];
  return `${date.getDate()} de ${months[date.getMonth()]} del ${date.getFullYear()}`;
};

const initialFormState = {
  lugar_fecha: '',
  empresa_cliente: '',
  ubicacion_sitio: '',
  fecha_medicion: '',
  hora_ejecucion: '',
  tecnico_responsable: 'ING. JUAN ERASMO CUAYA GRANADOS',
  tipo_sistema: 'Varilla / Electrodo',
  uso_sistema: 'Fuerza / Potencia',
  estado_clima: 'Soleado',
  humedad_suelo: 'Seco',
  tipo_terreno: '',
  instrumento_marca_modelo: '',
  instrumento_serie: '',
  instrumento_calibracion: '',
  instrumento_metodo: 'Caída de Potencial (62%)',
  distancia_z: '',
  dist_52_y: '',
  res_52: '',
  dist_62_y: '',
  res_62: '',
  dist_72_y: '',
  res_72: '',
  resistencia_final_registrada: '',
  variacion_terreno: '',
  terreno_estado: 'Estable',
  limite_solicitado: '25',
  conformidad_final: 'APROBADO',
  observaciones: '',
  nombre_firma_tecnico: 'ING. JUAN ERASMO CUAYA GRANADOS',
  nombre_firma_aprobador: 'Representante de la Empresa / Cliente'
};

// Shared inline-field style for the PDF document
const pdfInput = 'w-full bg-transparent border-b border-dashed border-slate-300 focus:border-[#c0392b] focus:outline-none text-[12px] font-semibold text-slate-800 py-1';
const pdfInputCenter = pdfInput + ' text-center';
const pdfLabel = 'col-span-1 bg-slate-50 px-4 py-2.5 font-bold text-slate-600 border-r border-slate-200 flex items-center text-[11px] leading-tight';

export default function ReportesPuestaTierraSection({ currentUser, readOnly = false }) {
  const [reportes, setReportes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeModal, setActiveModal] = useState(null); // 'create' | 'edit' | null
  const [selectedReporte, setSelectedReporte] = useState(null);
  const [form, setForm] = useState(initialFormState);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Draft management
  const [draftSavedAt, setDraftSavedAt] = useState(null);
  const [hasPendingDraft, setHasPendingDraft] = useState(false);
  const [showDraftBanner, setShowDraftBanner] = useState(false);

  // Check draft on mount
  useEffect(() => {
    const existing = getDraft(DRAFT_KEY);
    if (existing && existing.data) {
      setHasPendingDraft(true);
      setDraftSavedAt(existing.savedAt);
    }
  }, []);

  // Real-time auto-save when editing in create mode
  useEffect(() => {
    if (activeModal === 'create') {
      const timer = setTimeout(() => {
        saveDraft(DRAFT_KEY, form);
        setDraftSavedAt(new Date().toISOString());
        setHasPendingDraft(true);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [form, activeModal]);

  // Fetch reports
  const fetchReportes = async () => {
    setLoading(true);
    try {
      const data = await apiGetReportesPuestaTierra();
      setReportes(data || []);
    } catch (err) {
      console.error(err);
      setErrorMsg('No se pudieron cargar los reportes de puesta a tierra.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReportes();
  }, []);

  // Filtered reports
  const filteredReportes = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return reportes;
    return reportes.filter(r =>
      (r.empresa_cliente || '').toLowerCase().includes(q) ||
      (r.ubicacion_sitio || '').toLowerCase().includes(q) ||
      (r.tecnico_responsable || '').toLowerCase().includes(q)
    );
  }, [reportes, search]);

  // Open Create Modal
  const handleOpenCreate = (loadDraftDirectly = false) => {
    const existing = getDraft(DRAFT_KEY);
    const freshForm = {
      ...initialFormState,
      lugar_fecha: `El Marques, Querétaro, a ${getFechaEsp()}`,
      fecha_medicion: new Date().toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      hora_ejecucion: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false })
    };

    if (loadDraftDirectly && existing && existing.data) {
      setForm(existing.data);
      setShowDraftBanner(false);
    } else {
      setForm(freshForm);
      if (existing && existing.data) {
        setShowDraftBanner(true);
      } else {
        setShowDraftBanner(false);
      }
    }

    setErrorMsg('');
    setActiveModal('create');
  };

  const handleLoadDraft = () => {
    const existing = getDraft(DRAFT_KEY);
    if (existing && existing.data) {
      setForm(existing.data);
      setShowDraftBanner(false);
    }
  };

  const handleDiscardDraft = () => {
    clearDraft(DRAFT_KEY);
    setHasPendingDraft(false);
    setDraftSavedAt(null);
    setShowDraftBanner(false);
  };

  const handleManualSaveDraft = () => {
    saveDraft(DRAFT_KEY, form);
    const now = new Date().toISOString();
    setDraftSavedAt(now);
    setHasPendingDraft(true);
    alert(`Borrador guardado temporalmente (${formatDraftTime(now)}). Podrás retomarlo en cualquier momento.`);
  };

  // Open Edit Modal
  const handleOpenEdit = (reporte) => {
    setSelectedReporte(reporte);
    setForm({ ...initialFormState, ...reporte });
    setErrorMsg('');
    setShowDraftBanner(false);
    setActiveModal('edit');
  };

  // Open Duplicate Modal
  const handleDuplicate = (reporte) => {
    setForm({
      ...initialFormState,
      ...reporte,
      id: undefined,
      lugar_fecha: `El Marques, Querétaro, a ${getFechaEsp()}`,
      fecha_medicion: new Date().toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      hora_ejecucion: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false })
    });
    setErrorMsg('');
    setShowDraftBanner(false);
    setActiveModal('create');
  };

  // Save report
  const handleSave = async () => {
    if (!form.empresa_cliente?.trim()) {
      setErrorMsg('El nombre de la empresa / cliente es obligatorio.');
      return;
    }
    try {
      if (activeModal === 'create') {
        const newReporte = await apiCreateReportePuestaTierra(form);
        setReportes([newReporte, ...reportes]);
        clearDraft(DRAFT_KEY);
        setHasPendingDraft(false);
      } else if (activeModal === 'edit') {
        const updated = await apiUpdateReportePuestaTierra(selectedReporte.id, form);
        setReportes(reportes.map(r => r.id === selectedReporte.id ? updated : r));
      }
      setActiveModal(null);
      setSelectedReporte(null);
      setForm(initialFormState);
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || 'Error al guardar el reporte.');
    }
  };

  // Delete report
  const handleDelete = async (id) => {
    try {
      await apiDeleteReportePuestaTierra(id);
      setReportes(reportes.filter(r => r.id !== id));
      setConfirmDeleteId(null);
    } catch (err) {
      console.error(err);
      alert('Error al eliminar el reporte.');
    }
  };

  // Download secured PDF
  const handleDownloadPDF = async (reporte) => {
    setDownloadingId(reporte.id);
    try {
      await generateReportePuestaTierraPDF(reporte);
    } catch (err) {
      console.error(err);
      alert('Error al generar el PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  // Auto Calculations when measurements change
  const handleFieldChange = (field, val) => {
    setForm(prev => {
      const next = { ...prev, [field]: val };

      if (field === 'res_62') {
        next.resistencia_final_registrada = val;
      }

      if (field === 'res_52' || field === 'res_62' || field === 'res_72') {
        const r52 = parseFloat(next.res_52);
        const r62 = parseFloat(next.res_62);
        const r72 = parseFloat(next.res_72);
        if (!isNaN(r52) && !isNaN(r62) && !isNaN(r72) && r62 > 0) {
          const maxDiff = Math.max(Math.abs(r62 - r52), Math.abs(r72 - r62));
          const pct = ((maxDiff / r62) * 100).toFixed(1);
          next.variacion_terreno = pct;
          next.terreno_estado = parseFloat(pct) <= 5.0 ? 'Estable' : 'Inestable';
        }
      }

      if (field === 'res_62' || field === 'limite_solicitado') {
        const r62 = parseFloat(next.res_62);
        const limit = parseFloat(next.limite_solicitado);
        if (!isNaN(r62) && !isNaN(limit)) {
          next.conformidad_final = r62 <= limit ? 'APROBADO' : 'NO_CUMPLE';
        }
      }

      return next;
    });
  };

  return (
    <div className="animate-fadeIn">
      {errorMsg && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl flex items-center gap-3 text-sm">
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="ml-auto hover:text-red-900 font-bold">✖</button>
        </div>
      )}

      {/* Title block */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl font-black text-slate-800 tracking-tight">Reportes de Medición de Puesta a Tierra</h2>
          <p className="text-slate-500 text-xs mt-0.5">Control de registros y certificados de grounding bajo normativa REG-ELC-01</p>
        </div>
        {!readOnly && (
          <div className="flex items-center gap-3">
            {hasPendingDraft && (
              <button
                onClick={() => handleOpenCreate(true)}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl shadow-md text-sm transition-all"
                title={`Retomar borrador (${formatDraftTime(draftSavedAt)})`}
              >
                <Bookmark size={16} />
                Retomar Borrador
              </button>
            )}
            <button
              onClick={() => handleOpenCreate(false)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-ecg-rojo1 to-red-600 hover:from-red-700 hover:to-red-800 text-white font-bold rounded-xl shadow-md shadow-red-900/10 text-sm transition-all"
            >
              <Plus size={16} />
              Nuevo Reporte
            </button>
          </div>
        )}
      </div>

      {/* Filter and search */}
      <div className="mb-6 flex flex-col md:flex-row gap-3 items-center">
        <div className="relative w-full md:w-80">
          <input
            type="text"
            placeholder="Buscar por cliente, sitio, técnico..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm font-medium focus:outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
          />
          <Search size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
        </div>
        <div className="text-xs text-slate-400 font-semibold md:ml-auto">
          Mostrando {filteredReportes.length} de {reportes.length} reportes
        </div>
      </div>

      {/* Reports listing */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-2xl border border-slate-100">
          <div className="w-10 h-10 border-4 border-slate-200 border-t-ecg-rojo1 rounded-full animate-spin"></div>
          <span className="text-sm font-semibold text-slate-500 mt-4">Cargando reportes de Supabase...</span>
        </div>
      ) : filteredReportes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-2xl border border-slate-100 text-center px-4">
          <FileText size={48} className="text-slate-300 mb-3" />
          <h3 className="text-lg font-bold text-slate-700">No se encontraron reportes</h3>
          <p className="text-slate-400 text-sm max-w-sm mt-1">Registra tu primer reporte de puesta a tierra presionando el botón &quot;Nuevo Reporte&quot; superior.</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <th className="px-6 py-4">Empresa / Cliente</th>
                  <th className="px-6 py-4">Ubicación / Sitio</th>
                  <th className="px-6 py-4">Fecha Medición</th>
                  <th className="px-6 py-4 text-center">Resistencia (62%)</th>
                  <th className="px-6 py-4 text-center">Estado</th>
                  <th className="px-6 py-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredReportes.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-extrabold text-slate-800">{r.empresa_cliente}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">Técnico: {r.tecnico_responsable}</div>
                    </td>
                    <td className="px-6 py-4 text-slate-600 font-medium">{r.ubicacion_sitio || '—'}</td>
                    <td className="px-6 py-4 text-slate-500 font-semibold">
                      <div className="flex items-center gap-1.5">
                        <Calendar size={13} className="text-slate-400" />
                        {r.fecha_medicion || '—'}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center font-black text-ecg-rojo1 text-base">
                      {r.res_62 ? `${r.res_62} Ω` : '—'}
                    </td>
                    <td className="px-6 py-4 text-center">
                      {r.conformidad_final === 'APROBADO' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-green-50 text-green-700 border border-green-200">
                          <CheckCircle2 size={12} /> CUMPLE
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">
                          <AlertTriangle size={12} /> NO CUMPLE
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        onClick={() => handleDownloadPDF(r)}
                        disabled={downloadingId === r.id}
                        className="inline-flex items-center justify-center p-2 text-slate-500 hover:text-ecg-rojo1 hover:bg-red-50 rounded-xl transition-all"
                        title="Descargar PDF Seguro"
                      >
                        {downloadingId === r.id ? (
                          <div className="w-4 h-4 border-2 border-slate-400 border-t-ecg-rojo1 rounded-full animate-spin"></div>
                        ) : (
                          <Download size={16} />
                        )}
                      </button>
                      {!readOnly && (
                        <>
                          <button
                            onClick={() => handleDuplicate(r)}
                            className="inline-flex items-center justify-center p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
                            title="Duplicar Reporte"
                          >
                            <Copy size={16} />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(r)}
                            className="inline-flex items-center justify-center p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-all"
                            title="Editar"
                          >
                            <Edit2 size={16} />
                          </button>
                          {confirmDeleteId === r.id ? (
                            <div className="inline-flex items-center gap-1.5 ml-2">
                              <button
                                onClick={() => handleDelete(r.id)}
                                className="px-2.5 py-1 text-xs bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg transition-all"
                              >
                                Confirmar
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1 text-xs border border-slate-200 hover:bg-slate-50 text-slate-500 font-bold rounded-lg transition-all"
                              >
                                Cancelar
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(r.id)}
                              className="inline-flex items-center justify-center p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                              title="Eliminar"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════
          PDF-STYLE EDITOR MODAL
      ══════════════════════════════════════════════════ */}
      {activeModal && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setActiveModal(null)} />
          <div className="relative bg-slate-100 rounded-3xl shadow-2xl border border-slate-200 w-full max-w-3xl z-10 flex flex-col max-h-[92vh] animate-slideUp overflow-hidden">

            {/* ── Toolbar header ── */}
            <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200 rounded-t-3xl">
              <div className="flex items-center gap-3">
                <Activity className="text-ecg-rojo1" size={20} />
                <div>
                  <div className="font-black text-slate-800 text-sm">
                    {activeModal === 'create' ? 'Nuevo Reporte de Puesta a Tierra' : 'Editar Reporte de Puesta a Tierra'}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-slate-400 text-[10px]">REG-ELC-01 · NFPA 70 / 70B</span>
                    {activeModal === 'create' && draftSavedAt && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-green-50 text-green-700 border border-green-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
                        Auto-guardado {formatDraftTime(draftSavedAt)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button onClick={() => setActiveModal(null)} className="p-2 rounded-xl hover:bg-slate-100 transition-colors">
                <X size={18} className="text-slate-500" />
              </button>
            </div>

            {/* Draft recovery banner */}
            {activeModal === 'create' && showDraftBanner && (
              <div className="px-6 py-3 bg-amber-50 border-b border-amber-200 text-amber-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs font-semibold">
                <div className="flex items-center gap-2">
                  <Bookmark size={15} className="text-amber-600 flex-shrink-0" />
                  <span>Tienes un borrador guardado ({formatDraftTime(draftSavedAt)}). ¿Deseas retomarlo?</span>
                </div>
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <button type="button" onClick={handleLoadDraft}
                    className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold shadow-sm transition-all">
                    Retomar
                  </button>
                  <button type="button" onClick={handleDiscardDraft}
                    className="px-3 py-1 bg-white border border-amber-300 text-amber-800 rounded-lg hover:bg-amber-100 font-bold transition-all">
                    Descartar
                  </button>
                </div>
              </div>
            )}

            {/* ── PDF Document ── */}
            <div className="flex-1 overflow-y-auto p-5">
              <div className="bg-white shadow-md border border-slate-300 mx-auto" style={{ fontFamily: 'Arial, sans-serif', maxWidth: '700px' }}>

                {/* DOCUMENT HEADER */}
                <div className="bg-[#1a2744] text-white px-6 py-4 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-[9px] font-bold tracking-widest text-blue-300 uppercase mb-0.5">ECG Ingeniería y Mantenimiento</div>
                    <div className="text-[15px] font-black tracking-tight leading-tight">MEDICIÓN DE RESISTENCIA DE PUESTA A TIERRA</div>
                    <div className="text-[9px] text-blue-300 mt-1 font-semibold">REG-ELC-01 &nbsp;·&nbsp; NFPA 70 / 70B &nbsp;·&nbsp; IEEE Std 142</div>
                  </div>
                  <div className="text-right min-w-[200px]">
                    <div className="text-[8px] text-blue-300 uppercase tracking-wider font-semibold mb-1">Lugar y Fecha</div>
                    <input
                      type="text"
                      value={form.lugar_fecha}
                      onChange={(e) => handleFieldChange('lugar_fecha', e.target.value)}
                      className="text-right text-[10px] font-semibold bg-[#243460] text-white border border-blue-400/40 rounded px-2 py-1 w-full focus:outline-none focus:border-blue-300 placeholder-blue-400/60"
                      placeholder="El Marques, Qro., a 01 de enero del 2025"
                    />
                  </div>
                </div>

                {/* ── SEC 1: DATOS DE INSTALACIÓN ── */}
                <div className="border-b border-slate-200">
                  <div className="bg-[#c0392b] text-white px-5 py-1.5">
                    <span className="text-[10px] font-black uppercase tracking-widest">1. Datos de la Instalación</span>
                  </div>
                  <div className="divide-y divide-slate-100">

                    <div className="grid grid-cols-3">
                      <div className={pdfLabel}>Empresa / Cliente *</div>
                      <div className="col-span-2 px-4 py-1.5 flex items-center">
                        <input type="text" required value={form.empresa_cliente}
                          onChange={(e) => handleFieldChange('empresa_cliente', e.target.value)}
                          className={pdfInput} placeholder="Nombre del cliente o razón social" />
                      </div>
                    </div>

                    <div className="grid grid-cols-3">
                      <div className={pdfLabel}>Ubicación / Sitio</div>
                      <div className="col-span-2 px-4 py-1.5 flex items-center">
                        <input type="text" value={form.ubicacion_sitio}
                          onChange={(e) => handleFieldChange('ubicacion_sitio', e.target.value)}
                          className={pdfInput} placeholder="Sitio o nave industrial" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 divide-x divide-slate-200">
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Fecha</div>
                        <div className="col-span-2 px-4 py-1.5 flex items-center">
                          <input type="text" value={form.fecha_medicion}
                            onChange={(e) => handleFieldChange('fecha_medicion', e.target.value)}
                            className={pdfInput} placeholder="DD/MM/AAAA" />
                        </div>
                      </div>
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Hora</div>
                        <div className="col-span-2 px-4 py-1.5 flex items-center">
                          <input type="text" value={form.hora_ejecucion}
                            onChange={(e) => handleFieldChange('hora_ejecucion', e.target.value)}
                            className={pdfInput} placeholder="HH:MM" />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3">
                      <div className={pdfLabel}>Técnico Responsable</div>
                      <div className="col-span-2 px-4 py-1.5 flex items-center">
                        <input type="text" value={form.tecnico_responsable}
                          onChange={(e) => handleFieldChange('tecnico_responsable', e.target.value)}
                          className={pdfInput} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 divide-x divide-slate-200">
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Tipo Sistema</div>
                        <div className="col-span-2 px-3 py-1.5 flex items-center">
                          <select value={form.tipo_sistema}
                            onChange={(e) => handleFieldChange('tipo_sistema', e.target.value)}
                            className={pdfInput}>
                            <option>Varilla / Electrodo</option>
                            <option>Malla de Tierra</option>
                            <option>Placa</option>
                            <option>Otro</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Uso Sistema</div>
                        <div className="col-span-2 px-3 py-1.5 flex items-center">
                          <select value={form.uso_sistema}
                            onChange={(e) => handleFieldChange('uso_sistema', e.target.value)}
                            className={pdfInput}>
                            <option>Fuerza / Potencia</option>
                            <option>Pararrayos (SAC)</option>
                            <option>Telecomunicaciones</option>
                          </select>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* ── SEC 2: CONDICIONES CLIMÁTICAS ── */}
                <div className="border-b border-slate-200">
                  <div className="bg-[#2980b9] text-white px-5 py-1.5">
                    <span className="text-[10px] font-black uppercase tracking-widest">2. Condiciones Climáticas y del Terreno</span>
                  </div>
                  <div className="divide-y divide-slate-100">

                    <div className="grid grid-cols-3">
                      <div className={pdfLabel}>Estado del Clima</div>
                      <div className="col-span-2 px-4 py-2.5 flex items-center gap-5">
                        {['Soleado', 'Nublado', 'Lluvia'].map(c => (
                          <label key={c} className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700">
                            <input type="radio" name="estado_clima" value={c}
                              checked={form.estado_clima === c}
                              onChange={(e) => handleFieldChange('estado_clima', e.target.value)}
                              className="w-3.5 h-3.5 accent-[#2980b9]" />
                            {c}
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3">
                      <div className={pdfLabel}>Humedad del Suelo</div>
                      <div className="col-span-2 px-4 py-2.5 flex items-center gap-5">
                        {['Seco', 'Húmedo'].map(h => (
                          <label key={h} className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700">
                            <input type="radio" name="humedad_suelo" value={h}
                              checked={form.humedad_suelo === h}
                              onChange={(e) => handleFieldChange('humedad_suelo', e.target.value)}
                              className="w-3.5 h-3.5 accent-[#2980b9]" />
                            {h}
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3">
                      <div className={pdfLabel}>Tipo de Terreno</div>
                      <div className="col-span-2 px-4 py-1.5 flex items-center">
                        <input type="text" value={form.tipo_terreno}
                          onChange={(e) => handleFieldChange('tipo_terreno', e.target.value)}
                          className={`${pdfInput} focus:border-[#2980b9]`}
                          placeholder="Ej. Arcilloso, Rocoso, Tierra vegetal…" />
                      </div>
                    </div>

                  </div>
                </div>

                {/* ── SEC 3: EQUIPO DE MEDICIÓN ── */}
                <div className="border-b border-slate-200">
                  <div className="bg-[#27ae60] text-white px-5 py-1.5">
                    <span className="text-[10px] font-black uppercase tracking-widest">3. Equipo de Medición (Telurómetro)</span>
                  </div>
                  <div className="divide-y divide-slate-100">

                    <div className="grid grid-cols-2 divide-x divide-slate-200">
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Marca / Modelo</div>
                        <div className="col-span-2 px-4 py-1.5 flex items-center">
                          <input type="text" value={form.instrumento_marca_modelo}
                            onChange={(e) => handleFieldChange('instrumento_marca_modelo', e.target.value)}
                            className={`${pdfInput} focus:border-[#27ae60]`} placeholder="Ej. Megger DET4TC" />
                        </div>
                      </div>
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>No. Serie</div>
                        <div className="col-span-2 px-4 py-1.5 flex items-center">
                          <input type="text" value={form.instrumento_serie}
                            onChange={(e) => handleFieldChange('instrumento_serie', e.target.value)}
                            className={`${pdfInput} focus:border-[#27ae60]`} placeholder="S/N" />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 divide-x divide-slate-200">
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Últ. Calibración</div>
                        <div className="col-span-2 px-4 py-1.5 flex items-center">
                          <input type="text" value={form.instrumento_calibracion}
                            onChange={(e) => handleFieldChange('instrumento_calibracion', e.target.value)}
                            className={`${pdfInput} focus:border-[#27ae60]`} placeholder="DD/MM/AAAA" />
                        </div>
                      </div>
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Método</div>
                        <div className="col-span-2 px-3 py-1.5 flex items-center">
                          <select value={form.instrumento_metodo}
                            onChange={(e) => handleFieldChange('instrumento_metodo', e.target.value)}
                            className={`${pdfInput} focus:border-[#27ae60]`}>
                            <option>Caída de Potencial (62%)</option>
                            <option>Doble Pinza / Resistencia</option>
                          </select>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* ── SEC 4: MEDICIONES ── */}
                <div className="border-b border-slate-200">
                  <div className="bg-[#8e44ad] text-white px-5 py-1.5">
                    <span className="text-[10px] font-black uppercase tracking-widest">4. Tabla de Mediciones — Método Caída de Potencial</span>
                  </div>
                  <div className="px-5 py-3 space-y-3">
                    {/* Z distance */}
                    <div className="flex items-center gap-3 text-[11px]">
                      <span className="font-bold text-slate-600 flex-shrink-0">Distancia total al electrodo auxiliar (Z):</span>
                      <input type="text" value={form.distancia_z}
                        onChange={(e) => handleFieldChange('distancia_z', e.target.value)}
                        className="border-b-2 border-dashed border-slate-400 focus:border-[#8e44ad] focus:outline-none bg-transparent text-[12px] font-bold text-slate-800 py-1 w-36 text-center"
                        placeholder="Ej. 30 m" />
                    </div>
                    {/* Measurement table */}
                    <table className="w-full text-[11px] border border-slate-200">
                      <thead>
                        <tr className="bg-slate-100">
                          <th className="px-4 py-2 text-left font-black text-slate-600 uppercase tracking-wider border-r border-slate-200">Posición (%Z)</th>
                          <th className="px-4 py-2 text-center font-black text-slate-600 uppercase tracking-wider border-r border-slate-200">Distancia Y</th>
                          <th className="px-4 py-2 text-center font-black text-slate-600 uppercase tracking-wider">Resistencia (Ω)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="px-4 py-1.5 font-bold text-slate-700 border-r border-slate-200">52 %</td>
                          <td className="px-4 py-1.5 border-r border-slate-200">
                            <input type="text" value={form.dist_52_y}
                              onChange={(e) => handleFieldChange('dist_52_y', e.target.value)}
                              className="w-full text-center text-[11px] font-semibold bg-transparent border-b border-dashed border-slate-300 focus:border-[#8e44ad] focus:outline-none py-0.5"
                              placeholder="Ej. 15.6 m" />
                          </td>
                          <td className="px-4 py-1.5">
                            <input type="text" value={form.res_52}
                              onChange={(e) => handleFieldChange('res_52', e.target.value)}
                              className="w-full text-center text-[11px] font-bold bg-transparent border-b border-dashed border-slate-300 focus:border-[#8e44ad] focus:outline-none py-0.5"
                              placeholder="Ej. 4.8" />
                          </td>
                        </tr>
                        <tr className="bg-red-50">
                          <td className="px-4 py-1.5 font-black text-[#c0392b] border-r border-slate-200">62 % ★ Referencia</td>
                          <td className="px-4 py-1.5 border-r border-slate-200">
                            <input type="text" value={form.dist_62_y}
                              onChange={(e) => handleFieldChange('dist_62_y', e.target.value)}
                              className="w-full text-center text-[11px] font-semibold bg-transparent border-b border-dashed border-red-300 focus:border-[#c0392b] focus:outline-none py-0.5"
                              placeholder="Ej. 18.6 m" />
                          </td>
                          <td className="px-4 py-1.5">
                            <input type="text" value={form.res_62}
                              onChange={(e) => handleFieldChange('res_62', e.target.value)}
                              className="w-full text-center text-[13px] font-black text-[#c0392b] bg-transparent border-b-2 border-dashed border-red-400 focus:border-[#c0392b] focus:outline-none py-0.5"
                              placeholder="Ej. 5.1" />
                          </td>
                        </tr>
                        <tr>
                          <td className="px-4 py-1.5 font-bold text-slate-700 border-r border-slate-200">72 %</td>
                          <td className="px-4 py-1.5 border-r border-slate-200">
                            <input type="text" value={form.dist_72_y}
                              onChange={(e) => handleFieldChange('dist_72_y', e.target.value)}
                              className="w-full text-center text-[11px] font-semibold bg-transparent border-b border-dashed border-slate-300 focus:border-[#8e44ad] focus:outline-none py-0.5"
                              placeholder="Ej. 21.6 m" />
                          </td>
                          <td className="px-4 py-1.5">
                            <input type="text" value={form.res_72}
                              onChange={(e) => handleFieldChange('res_72', e.target.value)}
                              className="w-full text-center text-[11px] font-bold bg-transparent border-b border-dashed border-slate-300 focus:border-[#8e44ad] focus:outline-none py-0.5"
                              placeholder="Ej. 5.3" />
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* ── SEC 5: EVALUACIÓN ── */}
                <div className="border-b border-slate-200">
                  <div className="bg-[#d35400] text-white px-5 py-1.5">
                    <span className="text-[10px] font-black uppercase tracking-widest">5. Evaluación de Resultados</span>
                  </div>
                  <div className="divide-y divide-slate-100">

                    <div className="grid grid-cols-2 divide-x divide-slate-200">
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Resistencia Final (Ω)</div>
                        <div className="col-span-2 px-4 py-1.5 flex items-center">
                          <input type="text" value={form.resistencia_final_registrada}
                            onChange={(e) => handleFieldChange('resistencia_final_registrada', e.target.value)}
                            className="w-full text-center text-[15px] font-black text-[#c0392b] bg-transparent border-b-2 border-dashed border-red-400 focus:border-[#c0392b] focus:outline-none py-1" />
                        </div>
                      </div>
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Variación (%)</div>
                        <div className="col-span-2 px-3 py-1.5 flex items-center gap-2">
                          <input type="text" value={form.variacion_terreno}
                            onChange={(e) => handleFieldChange('variacion_terreno', e.target.value)}
                            className="w-14 text-center text-[11px] font-bold bg-transparent border-b border-dashed border-slate-300 focus:border-[#d35400] focus:outline-none py-1"
                            placeholder="Auto" />
                          <select value={form.terreno_estado}
                            onChange={(e) => handleFieldChange('terreno_estado', e.target.value)}
                            className="flex-1 text-[11px] font-semibold bg-transparent border-b border-dashed border-slate-300 focus:border-[#d35400] focus:outline-none py-1 text-slate-800">
                            <option value="Estable">Estable (≤ 5%)</option>
                            <option value="Inestable">Inestable (&gt; 5%)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 divide-x divide-slate-200">
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Límite Solicitado</div>
                        <div className="col-span-2 px-3 py-1.5 flex items-center">
                          <select value={form.limite_solicitado}
                            onChange={(e) => handleFieldChange('limite_solicitado', e.target.value)}
                            className="w-full text-[11px] font-semibold bg-transparent border-b border-dashed border-slate-300 focus:border-[#d35400] focus:outline-none py-1 text-slate-800">
                            <option value="25">≤ 25 Ω (Estándar NEC / NFPA 70)</option>
                            <option value="5">≤ 5 Ω (Industrial)</option>
                            <option value="1">≤ 1 Ω (Crítico)</option>
                          </select>
                        </div>
                      </div>
                      <div className="grid grid-cols-3">
                        <div className={pdfLabel}>Conformidad Final</div>
                        <div className="col-span-2 px-3 py-1.5 flex items-center">
                          <select value={form.conformidad_final}
                            onChange={(e) => handleFieldChange('conformidad_final', e.target.value)}
                            className={`w-full text-[12px] font-black bg-transparent border-b-2 border-dashed focus:outline-none py-1
                              ${form.conformidad_final === 'APROBADO' ? 'text-green-700 border-green-400' : 'text-red-700 border-red-400'}`}>
                            <option value="APROBADO">✅ APROBADO — CUMPLE</option>
                            <option value="NO_CUMPLE">❌ NO CUMPLE — Requiere Adecuación</option>
                          </select>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* ── SEC 6: OBSERVACIONES Y FIRMAS ── */}
                <div>
                  <div className="bg-[#1a2744] text-white px-5 py-1.5">
                    <span className="text-[10px] font-black uppercase tracking-widest">6. Observaciones y Firmas Autorizadas</span>
                  </div>

                  {/* Observaciones */}
                  <div className="px-5 py-3 border-b border-slate-200">
                    <div className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Observaciones y Recomendaciones Técnicas</div>
                    <WordToolbar
                      value={form.observaciones}
                      onChange={(val) => handleFieldChange('observaciones', val)}
                      rows={3}
                      placeholder="Detalles sobre corrosión, estado de soldaduras exotérmicas, electrodos, etc..."
                    />
                  </div>

                  {/* Signature block */}
                  <div className="grid grid-cols-2 divide-x divide-slate-200">
                    <div className="px-6 py-5 flex flex-col items-center gap-2">
                      <div className="w-full border-t-2 border-slate-400 pt-8"></div>
                      <input type="text" value={form.nombre_firma_tecnico}
                        onChange={(e) => handleFieldChange('nombre_firma_tecnico', e.target.value)}
                        className="w-full text-center text-[11px] font-bold text-slate-800 bg-transparent border-b border-dashed border-slate-300 focus:border-[#1a2744] focus:outline-none py-1" />
                      <div className="text-[9px] text-slate-500 font-semibold uppercase tracking-wider">Técnico Responsable / Firma</div>
                    </div>
                    <div className="px-6 py-5 flex flex-col items-center gap-2">
                      <div className="w-full border-t-2 border-slate-400 pt-8"></div>
                      <input type="text" value={form.nombre_firma_aprobador}
                        onChange={(e) => handleFieldChange('nombre_firma_aprobador', e.target.value)}
                        className="w-full text-center text-[11px] font-bold text-slate-800 bg-transparent border-b border-dashed border-slate-300 focus:border-[#1a2744] focus:outline-none py-1" />
                      <div className="text-[9px] text-slate-500 font-semibold uppercase tracking-wider">Representante del Cliente / Firma</div>
                    </div>
                  </div>

                  {/* Document footer band */}
                  <div className="bg-slate-50 border-t border-slate-200 px-5 py-2 flex items-center justify-between">
                    <span className="text-[8px] text-slate-400 font-semibold">ECG Ingeniería y Mantenimiento · REG-ELC-01</span>
                    <span className="text-[8px] text-slate-400 font-semibold">Cumplimiento NFPA 70 / 70B</span>
                  </div>
                </div>

              </div>{/* /PDF Document */}
            </div>{/* /scroll area */}

            {/* ── Footer action bar ── */}
            <div className="px-6 py-4 border-t border-slate-200 bg-white rounded-b-3xl flex items-center justify-between">
              <div>
                {activeModal === 'create' && (
                  <button type="button" onClick={handleManualSaveDraft}
                    className="px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-bold transition-all flex items-center gap-1.5">
                    <Save size={15} className="text-amber-700" />
                    Guardar Borrador
                  </button>
                )}
              </div>
              <div className="flex gap-3">
                <button type="button"
                  onClick={() => { setActiveModal(null); setSelectedReporte(null); }}
                  className="px-5 py-2 rounded-xl border border-slate-200 text-slate-600 text-sm font-bold hover:bg-slate-50 hover:border-slate-300 transition-all">
                  Cancelar
                </button>
                <button type="button" onClick={handleSave}
                  className="px-6 py-2 rounded-xl bg-gradient-to-r from-ecg-rojo1 to-red-600 hover:from-red-700 hover:to-red-800 text-white text-sm font-bold shadow-md shadow-red-900/10 transition-all flex items-center gap-1.5">
                  <FileCheck size={16} />
                  {activeModal === 'create' ? 'Crear Reporte' : 'Guardar Cambios'}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
