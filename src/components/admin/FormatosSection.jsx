import React, { useState, useMemo } from 'react';
import {
  FileText, FileSpreadsheet, Download, Search, ExternalLink,
  FolderOpen, ShieldCheck, HardDrive, Cloud, HelpCircle,
  ChevronDown, ChevronUp, Copy, Check, LayoutGrid, List,
  Tag, Calendar, Files,
} from 'lucide-react';
import { FORMATOS_DATA, FORMATO_CATEGORIAS } from '../../data/formatos';

/* ─── Helpers de URL y descarga directa ─── */
const getSourceInfo = (url = '') => {
  if (!url) return { type: 'local', label: 'Sin archivo', isExternal: false };
  if (url.startsWith('/') || !/^https?:\/\//i.test(url)) {
    return { type: 'local', label: 'Sitio Web (CDN)', isExternal: false };
  }
  if (/drive\.google\.com|docs\.google\.com/i.test(url)) {
    return { type: 'gdrive', label: 'Google Drive', isExternal: true };
  }
  if (/onedrive\.live\.com|1drv\.ms|sharepoint\.com/i.test(url)) {
    return { type: 'onedrive', label: 'OneDrive', isExternal: true };
  }
  return { type: 'external', label: 'Enlace externo', isExternal: true };
};

const getDirectDownloadUrl = (url = '', tipo = 'word') => {
  if (!url) return '';

  // Google Drive archivo: /file/d/ID/... o ?id=ID
  const gdriveFileMatch = url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i)
    || url.match(/drive\.google\.com\/open\?id=([^&#]+)/i);
  if (gdriveFileMatch) {
    return `https://drive.google.com/uc?export=download&id=${gdriveFileMatch[1]}`;
  }

  // Google Docs nativo -> exportar a .docx
  const gdocMatch = url.match(/docs\.google\.com\/document\/d\/([^/?#]+)/i);
  if (gdocMatch) {
    return `https://docs.google.com/document/d/${gdocMatch[1]}/export?format=docx`;
  }

  // Google Sheets nativo -> exportar a .xlsx
  const gsheetMatch = url.match(/docs\.google\.com\/spreadsheets\/d\/([^/?#]+)/i);
  if (gsheetMatch) {
    return `https://docs.google.com/spreadsheets/d/${gsheetMatch[1]}/export?format=xlsx`;
  }

  // OneDrive / SharePoint -> agregar download=1 si no existe
  if (/onedrive\.live\.com|sharepoint\.com/i.test(url) && !/[?&]download=1/i.test(url)) {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}download=1`;
  }

  // Archivo local en /public/assets/formatos/ o enlace directo (GitHub Raw, R2, Cloudinary, etc.)
  return url;
};

const inferExtension = (formato) => {
  if (formato.extension) return formato.extension.toLowerCase();
  const match = (formato.nombreArchivo || formato.url || '').match(/(\.[a-z0-9]{2,5})(?:[?#]|$)/i);
  if (match) return match[1].toLowerCase();
  return formato.tipo === 'excel' ? '.xlsx' : '.docx';
};

const getSuggestedFilename = (formato) => {
  if (formato.nombreArchivo) return formato.nombreArchivo;
  const ext = inferExtension(formato);
  const cleanName = (formato.nombre || 'formato')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const prefix = formato.codigo ? `${formato.codigo}_` : '';
  return `${prefix}${cleanName}${ext}`;
};

const TIPO_CONFIG = {
  word: {
    label: 'Word',
    badgeCls: 'bg-blue-50 text-blue-700 border-blue-200',
    iconBg: 'bg-blue-100 text-blue-600',
    btnCls: 'bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white shadow-blue-200',
    Icon: FileText,
  },
  excel: {
    label: 'Excel',
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconBg: 'bg-emerald-100 text-emerald-600',
    btnCls: 'bg-gradient-to-r from-emerald-600 to-emerald-700 hover:from-emerald-700 hover:to-emerald-800 text-white shadow-emerald-200',
    Icon: FileSpreadsheet,
  },
};

/* ─── Componente Principal ─── */
const FormatosSection = ({ currentUser }) => {
  const [search, setSearch] = useState('');
  const [tipoFilter, setTipoFilter] = useState('todos'); // 'todos' | 'word' | 'excel'
  const [catFilter, setCatFilter] = useState('todas');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [showGuide, setShowGuide] = useState(FORMATOS_DATA.length === 0);
  const [copiedId, setCopiedId] = useState(null);

  // Categorías dinámicas (predefinidas + cualquier extra que agreguen en FORMATOS_DATA)
  const categorias = useMemo(() => {
    const set = new Set(FORMATO_CATEGORIAS);
    FORMATOS_DATA.forEach((f) => {
      if (f.categoria) set.add(f.categoria);
    });
    return Array.from(set);
  }, []);

  // Contadores KPI
  const stats = useMemo(() => {
    const word = FORMATOS_DATA.filter((f) => f.tipo === 'word').length;
    const excel = FORMATOS_DATA.filter((f) => f.tipo === 'excel').length;
    const catsUsadas = new Set(FORMATOS_DATA.map((f) => f.categoria).filter(Boolean)).size;
    return { total: FORMATOS_DATA.length, word, excel, catsUsadas };
  }, []);

  // Filtrado
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FORMATOS_DATA.filter((f) => {
      if (tipoFilter !== 'todos' && f.tipo !== tipoFilter) return false;
      if (catFilter !== 'todas' && f.categoria !== catFilter) return false;
      if (!q) return true;
      return (
        (f.nombre || '').toLowerCase().includes(q) ||
        (f.codigo || '').toLowerCase().includes(q) ||
        (f.descripcion || '').toLowerCase().includes(q) ||
        (f.categoria || '').toLowerCase().includes(q)
      );
    });
  }, [search, tipoFilter, catFilter]);

  const handleCopyLink = async (formato) => {
    const downloadUrl = getDirectDownloadUrl(formato.url, formato.tipo);
    const fullUrl = downloadUrl.startsWith('/')
      ? `${window.location.origin}${downloadUrl}`
      : downloadUrl;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(formato.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      /* ignorar si el navegador bloquea portapapeles */
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Formatos Word y Excel
            </h1>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              <ShieldCheck size={12} /> Admin / Superadmin
            </span>
          </div>
          <p className="text-slate-500 text-sm mt-1">
            Repositorio oficial de plantillas y formatos descargables de ECG Corporativo (sin consumo de base de datos).
          </p>
        </div>

        <button
          onClick={() => setShowGuide((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-sm transition-all self-start sm:self-auto"
        >
          <HelpCircle size={15} className="text-blue-600" />
          ¿Cómo agregar formatos gratis?
          {showGuide ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {/* Guía colapsable: cómo guardar formatos sin ocupar BD y gratis */}
      {showGuide && (
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 text-white rounded-2xl p-6 shadow-lg border border-slate-800">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-sky-400 mb-1">
                Almacenamiento 100% Gratis · 0 KB en Base de Datos
              </p>
              <h2 className="text-lg font-extrabold">
                Dos formas gratuitas de guardar y publicar tus formatos
              </h2>
            </div>
            <button
              onClick={() => setShowGuide(false)}
              className="text-xs font-bold text-slate-400 hover:text-white px-2.5 py-1 rounded-lg hover:bg-white/10 transition-colors"
            >
              Ocultar
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Opción 1 */}
            <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-sky-500/20 text-sky-300 flex items-center justify-center flex-shrink-0">
                  <HardDrive size={16} />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-white">
                    Opción 1: Carpeta del proyecto (Recomendada)
                  </h3>
                  <p className="text-[11px] text-sky-300 font-semibold">
                    Gratis en Vercel CDN · Descarga instantánea en 1 clic
                  </p>
                </div>
              </div>
              <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  Copia tus archivos <code className="bg-white/10 px-1.5 py-0.5 rounded text-sky-200">.docx</code> y{' '}
                  <code className="bg-white/10 px-1.5 py-0.5 rounded text-emerald-200">.xlsx</code> en la carpeta{' '}
                  <code className="bg-white/10 px-1.5 py-0.5 rounded text-white">public/assets/formatos/</code>.
                </li>
                <li>
                  Regístralos en el archivo{' '}
                  <code className="bg-white/10 px-1.5 py-0.5 rounded text-white">src/data/formatos.js</code> con la ruta{' '}
                  <code className="bg-white/10 px-1.5 py-0.5 rounded text-sky-200">/assets/formatos/nombre.docx</code>.
                </li>
                <li>
                  Haz <code className="bg-white/10 px-1.5 py-0.5 rounded text-white">git push</code> a GitHub y Vercel los publica automáticamente sin usar Supabase.
                </li>
              </ol>
            </div>

            {/* Opción 2 */}
            <div className="bg-white/5 border border-white/10 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center flex-shrink-0">
                  <Cloud size={16} />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-white">
                    Opción 2: Google Drive o OneDrive (Nube gratis)
                  </h3>
                  <p className="text-[11px] text-emerald-300 font-semibold">
                    15 GB gratis en Drive · Ideal si editan los archivos con frecuencia
                  </p>
                </div>
              </div>
              <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  Sube el Word o Excel a una carpeta de Google Drive o OneDrive corporativo.
                </li>
                <li>
                  Compártelo como <strong>“Cualquier persona con el enlace (Lector)”</strong> y copia el link.
                </li>
                <li>
                  Pega ese enlace en el campo <code className="bg-white/10 px-1.5 py-0.5 rounded text-emerald-200">url</code> de{' '}
                  <code className="bg-white/10 px-1.5 py-0.5 rounded text-white">src/data/formatos.js</code>: este panel lo convierte solo a descarga directa.
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Formatos</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <Files size={16} />
            </div>
          </div>
          <p className="text-3xl font-black text-slate-800">{stats.total}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">disponibles para descarga</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Word (.docx)</span>
            <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
              <FileText size={16} />
            </div>
          </div>
          <p className="text-3xl font-black text-blue-700">{stats.word}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">documentos y actas</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Excel (.xlsx)</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <FileSpreadsheet size={16} />
            </div>
          </div>
          <p className="text-3xl font-black text-emerald-700">{stats.excel}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">hojas de cálculo y checklists</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Categorías</span>
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
              <FolderOpen size={16} />
            </div>
          </div>
          <p className="text-3xl font-black text-slate-800">{stats.catsUsadas}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">de {categorias.length} áreas configuradas</p>
        </div>
      </div>

      {/* Barra de búsqueda y filtros */}
      <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
        {/* Buscador */}
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, código (ej. FOR-ADM-01) o descripción..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition-all"
          />
        </div>

        {/* Filtro tipo Word / Excel */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start lg:self-auto">
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'word',  label: 'Word'  },
            { id: 'excel', label: 'Excel' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setTipoFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
                tipoFilter === tab.id
                  ? tab.id === 'word'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : tab.id === 'excel'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-white text-slate-800 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filtro categoría */}
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        >
          <option value="todas">Todas las categorías</option>
          {categorias.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        {/* Vista Tarjetas / Lista */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl self-end lg:self-auto">
          <button
            onClick={() => setViewMode('grid')}
            title="Vista en tarjetas"
            className={`p-2 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-700'}`}
          >
            <LayoutGrid size={15} />
          </button>
          <button
            onClick={() => setViewMode('list')}
            title="Vista en lista"
            className={`p-2 rounded-lg transition-all ${viewMode === 'list' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-400 hover:text-slate-700'}`}
          >
            <List size={15} />
          </button>
        </div>
      </div>

      {/* Estado vacío o listado */}
      {FORMATOS_DATA.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-200 p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-500 flex items-center justify-center mx-auto mb-4">
            <FolderOpen size={30} />
          </div>
          <h3 className="text-lg font-extrabold text-slate-800 mb-1.5">
            Aún no hay formatos cargados
          </h3>
          <p className="text-sm text-slate-500 max-w-lg mx-auto mb-5 leading-relaxed">
            Coloca tus archivos Word (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.docx</code>) y Excel (<code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">.xlsx</code>) en{' '}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">public/assets/formatos/</code>{' '}
            (o súbelos a Google Drive / OneDrive) y regístralos en{' '}
            <code className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-700">src/data/formatos.js</code>.
          </p>
          {!showGuide && (
            <button
              onClick={() => setShowGuide(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-all"
            >
              <HelpCircle size={15} /> Ver guía paso a paso
            </button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center shadow-sm">
          <p className="text-slate-700 font-bold mb-1">Sin resultados</p>
          <p className="text-slate-400 text-sm mb-4">No encontramos formatos que coincidan con tu búsqueda o filtros.</p>
          <button
            onClick={() => { setSearch(''); setTipoFilter('todos'); setCatFilter('todas'); }}
            className="text-xs font-bold text-blue-600 hover:text-blue-700 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 transition-colors"
          >
            Limpiar filtros
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        /* Vista en tarjetas */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((formato) => {
            const cfg = TIPO_CONFIG[formato.tipo] || TIPO_CONFIG.word;
            const TypeIcon = cfg.Icon;
            const ext = inferExtension(formato).toUpperCase();
            const source = getSourceInfo(formato.url);
            const downloadUrl = getDirectDownloadUrl(formato.url, formato.tipo);
            const filename = getSuggestedFilename(formato);

            return (
              <div
                key={formato.id}
                className="bg-white rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Cabecera tarjeta */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${cfg.iconBg}`}>
                        <TypeIcon size={22} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {formato.codigo && (
                            <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                              {formato.codigo}
                            </span>
                          )}
                          <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md border ${cfg.badgeCls}`}>
                            {cfg.label} · {ext}
                          </span>
                        </div>
                        <h3 className="font-extrabold text-slate-800 text-sm mt-1 leading-snug">
                          {formato.nombre}
                        </h3>
                      </div>
                    </div>
                  </div>

                  {/* Descripción */}
                  {formato.descripcion && (
                    <p className="text-xs text-slate-500 leading-relaxed line-clamp-3">
                      {formato.descripcion}
                    </p>
                  )}

                  {/* Metadatos */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-400 font-semibold">
                    {formato.categoria && (
                      <span className="inline-flex items-center gap-1 bg-slate-50 border border-slate-100 px-2 py-0.5 rounded-lg text-slate-600">
                        <Tag size={11} /> {formato.categoria}
                      </span>
                    )}
                    {formato.version && (
                      <span className="bg-slate-50 border border-slate-100 px-2 py-0.5 rounded-lg text-slate-500">
                        {formato.version}
                      </span>
                    )}
                    {formato.actualizado && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={11} /> {formato.actualizado}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 ml-auto text-[10px] text-slate-400">
                      {source.isExternal ? <Cloud size={11} /> : <HardDrive size={11} />}
                      {source.label}
                    </span>
                  </div>
                </div>

                {/* Acciones */}
                <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                  <a
                    href={downloadUrl}
                    download={source.isExternal ? undefined : filename}
                    target={source.isExternal ? '_blank' : undefined}
                    rel={source.isExternal ? 'noopener noreferrer' : undefined}
                    className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold shadow-sm transition-all ${cfg.btnCls}`}
                  >
                    <Download size={14} />
                    Descargar {ext}
                  </a>

                  {source.isExternal && (
                    <a
                      href={formato.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Abrir en la nube"
                      className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:text-blue-600 hover:border-blue-200 hover:bg-blue-50 transition-all"
                    >
                      <ExternalLink size={14} />
                    </a>
                  )}

                  <button
                    onClick={() => handleCopyLink(formato)}
                    title="Copiar enlace de descarga"
                    className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-all"
                  >
                    {copiedId === formato.id ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Vista en tabla */
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100">
                  <th className="px-5 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Formato</th>
                  <th className="px-5 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Tipo</th>
                  <th className="px-5 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Categoría</th>
                  <th className="px-5 py-3 text-left text-[11px] font-bold text-slate-400 uppercase tracking-wider">Versión / Fecha</th>
                  <th className="px-5 py-3 text-right text-[11px] font-bold text-slate-400 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {filtered.map((formato) => {
                  const cfg = TIPO_CONFIG[formato.tipo] || TIPO_CONFIG.word;
                  const TypeIcon = cfg.Icon;
                  const ext = inferExtension(formato).toUpperCase();
                  const source = getSourceInfo(formato.url);
                  const downloadUrl = getDirectDownloadUrl(formato.url, formato.tipo);
                  const filename = getSuggestedFilename(formato);

                  return (
                    <tr key={formato.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${cfg.iconBg}`}>
                            <TypeIcon size={18} />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              {formato.codigo && (
                                <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                  {formato.codigo}
                                </span>
                              )}
                              <span className="font-bold text-sm text-slate-800">{formato.nombre}</span>
                            </div>
                            {formato.descripcion && (
                              <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">{formato.descripcion}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border ${cfg.badgeCls}`}>
                          {cfg.label} ({ext})
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-semibold text-slate-600">
                        {formato.categoria || '—'}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{formato.version || 'v1.0'}</span>
                        {formato.actualizado && (
                          <span className="block text-[11px] text-slate-400">{formato.actualizado}</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={downloadUrl}
                            download={source.isExternal ? undefined : filename}
                            target={source.isExternal ? '_blank' : undefined}
                            rel={source.isExternal ? 'noopener noreferrer' : undefined}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${cfg.btnCls}`}
                          >
                            <Download size={13} /> Descargar
                          </a>
                          {source.isExternal && (
                            <a
                              href={formato.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Abrir en la nube"
                              className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-all"
                            >
                              <ExternalLink size={14} />
                            </a>
                          )}
                          <button
                            onClick={() => handleCopyLink(formato)}
                            title="Copiar enlace"
                            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all"
                          >
                            {copiedId === formato.id ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default FormatosSection;
