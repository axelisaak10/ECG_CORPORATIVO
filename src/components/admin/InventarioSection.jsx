import React, { useState, useEffect, useMemo } from 'react';
import {
  Boxes, Package, ArrowUpRight, ArrowDownLeft, ArrowRightLeft,
  Search, Plus, Filter, Clock, MapPin, User, Tag, ShieldCheck,
  Wrench, AlertTriangle, History, QrCode, CheckCircle2, XCircle,
  ChevronRight, Calendar, FileText, Trash2, Edit3, Eye, RotateCcw,
  Building2, Warehouse, ChevronDown, Check, X, RefreshCw, Settings, FolderPlus
} from 'lucide-react';
import {
  apiGetInventario,
  apiCreateInventarioItem,
  apiUpdateInventarioItem,
  apiDeleteInventarioItem
} from '../../utils/api';

// Solo 3 Estados de Uso permitidos: Disponible, En Uso, Dado de Baja
const ESTADOS = {
  DISPONIBLE: { label: 'Disponible', color: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: CheckCircle2 },
  EN_USO: { label: 'En Uso', color: 'bg-blue-100 text-blue-800 border-blue-200', icon: MapPin },
  BAJA: { label: 'Dado de Baja', color: 'bg-rose-100 text-rose-800 border-rose-200', icon: XCircle },
};

function mapArticulo(a) {
  return {
    id: a.id,
    codigo: a.codigo,
    nombre: a.nombre,
    categoria: a.categoria || '',
    descripcion: a.descripcion || '',
    numSerie: a.num_serie || a.numSerie || '',
    estado: a.estado || 'DISPONIBLE',
    ultimaUbicacionId: a.ultima_ubicacion_id || a.ultimaUbicacionId || '',
    ultimoUsoFecha: a.ultimo_uso_fecha || a.ultimoUsoFecha || '',
    ultimoResponsable: a.ultimo_responsable || a.ultimoResponsable || '',
    createdAt: a.created_at || a.createdAt || '',
  };
}

function mapUbicacion(u) {
  return {
    id: u.id,
    nombre: u.nombre,
    tipo: u.tipo || 'SITIO',
    direccion: u.direccion || '',
    responsable: u.responsable || '',
  };
}

function mapMovimiento(m) {
  return {
    id: m.id,
    articuloId: m.articulo_id || m.articuloId,
    tipoMovimiento: m.tipo_movimiento || m.tipoMovimiento,
    origenId: m.origen_id || m.origenId || '',
    destinoId: m.destino_id || m.destinoId,
    responsable: m.responsable,
    fechaMovimiento: m.fecha_movimiento || m.fechaMovimiento,
    observaciones: m.observaciones || '',
  };
}

export default function InventarioSection() {
  // ── Estado de datos (solo desde API/Supabase) ────────────────────────────
  const [categorias, setCategorias] = useState([]);
  const [ubicaciones, setUbicaciones] = useState([]);
  const [articulos, setArticulos] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Limpiar localStorage viejo para que no interfiera
  useEffect(() => {
    ['ecg_inventario_articulos','ecg_inventario_ubicaciones',
     'ecg_inventario_movimientos','ecg_inventario_categorias'].forEach(k => localStorage.removeItem(k));
  }, []);

  // Cargar TODOS los datos desde el backend / Supabase
  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGetInventario('all');
      setCategorias(data.categorias || []);
      setUbicaciones((data.ubicaciones || []).map(mapUbicacion));
      setArticulos((data.articulos || []).map(mapArticulo));
      setMovimientos((data.movimientos || []).map(mapMovimiento));
    } catch (err) {
      setError(err.message || 'Error al conectar con el servidor.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // Navegación interna y filtros
  const [activeSubTab, setActiveSubTab] = useState('articulos'); // 'articulos' | 'movimientos' | 'ubicaciones'
  const [searchQuery, setSearchQuery] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('TODOS');
  const [categoriaFilter, setCategoriaFilter] = useState('TODAS');
  const [ubicacionFilter, setUbicacionFilter] = useState('TODAS');

  // Modales
  const [showArticuloModal, setShowArticuloModal] = useState(false);
  const [showMovimientoModal, setShowMovimientoModal] = useState(false);
  const [showUbicacionModal, setShowUbicacionModal] = useState(false);
  const [showCategoriaModal, setShowCategoriaModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);

  // Elemento seleccionado para edición
  const [selectedArticulo, setSelectedArticulo] = useState(null);
  const [editingArticulo, setEditingArticulo] = useState(null);
  const [editingUbicacion, setEditingUbicacion] = useState(null);

  // Nueva categoría temporal al crear equipo
  const [nuevaCatInput, setNuevaCatInput] = useState('');
  const [isAddingNewCatInModal, setIsAddingNewCatInModal] = useState(false);

  // Estado del gestor de categorías
  const [newCatName, setNewCatName] = useState('');
  const [editingCatIndex, setEditingCatIndex] = useState(null);
  const [editingCatName, setEditingCatName] = useState('');

  // Formulario de Movimiento (Check-In / Check-Out)
  const [movForm, setMovForm] = useState({
    articuloId: '',
    tipoMovimiento: 'SALIDA',
    origenId: '',
    destinoId: '',
    responsable: '',
    observaciones: ''
  });

  // Formulario de Artículo nuevo / edición
  const [artForm, setArtForm] = useState({
    codigo: '',
    nombre: '',
    categoria: categorias[0] || 'Equipos de Medición',
    descripcion: '',
    numSerie: '',
    estado: 'DISPONIBLE',
    ultimaUbicacionId: ubicaciones[0]?.id || '',
    ultimoResponsable: ''
  });

  // Formulario Ubicación nueva / edición
  const [ubForm, setUbForm] = useState({
    nombre: '',
    tipo: 'SITIO',
    direccion: '',
    responsable: ''
  });

  // Metrics KPI (3 Estados)
  const kpis = useMemo(() => {
    const total = articulos.length;
    const disponibles = articulos.filter(a => a.estado === 'DISPONIBLE').length;
    const enUso = articulos.filter(a => a.estado === 'EN_USO').length;
    const baja = articulos.filter(a => a.estado === 'BAJA').length;
    return { total, disponibles, enUso, baja };
  }, [articulos]);

  // Artículos filtrados
  const filteredArticulos = useMemo(() => {
    return articulos.filter(art => {
      const matchSearch =
        art.nombre.toLowerCase().includes(searchQuery.toLowerCase()) ||
        art.codigo.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (art.ultimoResponsable && art.ultimoResponsable.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (art.numSerie && art.numSerie.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchEstado = estadoFilter === 'TODOS' || art.estado === estadoFilter;
      const matchCategoria = categoriaFilter === 'TODAS' || art.categoria === categoriaFilter;
      const matchUbicacion = ubicacionFilter === 'TODAS' || art.ultimaUbicacionId === ubicacionFilter;

      return matchSearch && matchEstado && matchCategoria && matchUbicacion;
    });
  }, [articulos, searchQuery, estadoFilter, categoriaFilter, ubicacionFilter]);

  // Abrir modal de Check-In o Check-Out directo para un artículo
  const handleOpenMovimiento = (art, defaultTipo = 'SALIDA') => {
    const almacén = ubicaciones.find(u => u.tipo === 'ALMACEN') || ubicaciones[0];
    const ubicacionActual = ubicaciones.find(u => u.id === art.ultimaUbicacionId) || almacén;

    setMovForm({
      articuloId: art.id,
      tipoMovimiento: defaultTipo,
      origenId: defaultTipo === 'ENTRADA' ? (art.ultimaUbicacionId || ubicacionActual.id) : almacén.id,
      destinoId: defaultTipo === 'ENTRADA' ? almacén.id : (ubicaciones.find(u => u.id !== almacén.id)?.id || almacén.id),
      responsable: defaultTipo === 'ENTRADA' ? 'Almacén Central' : (art.ultimoResponsable || ''),
      observaciones: ''
    });
    setSelectedArticulo(art);
    setShowMovimientoModal(true);
  };

  // Guardar movimiento (Check-In / Check-Out)
  const handleSaveMovimiento = async (e) => {
    e.preventDefault();
    if (!movForm.articuloId || !movForm.destinoId || !movForm.responsable.trim()) {
      alert('Por favor completa los campos requeridos (Artículo, Destino y Responsable).');
      return;
    }
    try {
      await apiCreateInventarioItem('movimiento', {
        articuloId: movForm.articuloId,
        tipoMovimiento: movForm.tipoMovimiento,
        origenId: movForm.origenId,
        destinoId: movForm.destinoId,
        responsable: movForm.responsable.trim(),
        observaciones: movForm.observaciones.trim()
      });
      setShowMovimientoModal(false);
      await loadData();
    } catch (err) {
      alert('Error al guardar movimiento: ' + err.message);
    }
  };

  // Guardar equipo (Crear / Editar todo)
  const handleSaveArticulo = async (e) => {
    e.preventDefault();
    if (!artForm.codigo.trim() || !artForm.nombre.trim()) {
      alert('El código y el nombre del equipo son obligatorios.');
      return;
    }

    let finalCategoria = artForm.categoria;
    if (isAddingNewCatInModal && nuevaCatInput.trim()) {
      finalCategoria = nuevaCatInput.trim();
      if (!categorias.includes(finalCategoria)) {
        try { await apiCreateInventarioItem('categoria', { nombre: finalCategoria }); } catch (_) {}
      }
    }

    const itemData = {
      codigo: artForm.codigo.trim(),
      nombre: artForm.nombre.trim(),
      categoria: finalCategoria,
      descripcion: artForm.descripcion?.trim() || '',
      numSerie: artForm.numSerie?.trim() || '',
      estado: artForm.estado,
      ultimaUbicacionId: artForm.ultimaUbicacionId,
      ultimoResponsable: artForm.ultimoResponsable?.trim() || 'Almacén Central'
    };

    try {
      if (editingArticulo) {
        await apiUpdateInventarioItem('articulo', editingArticulo.id, itemData);
      } else {
        await apiCreateInventarioItem('articulo', itemData);
      }
      setShowArticuloModal(false);
      setEditingArticulo(null);
      setIsAddingNewCatInModal(false);
      setNuevaCatInput('');
      await loadData();
    } catch (err) {
      alert('Error al guardar equipo: ' + err.message);
    }
  };

  // Abrir modal de nueva ubicación
  const handleOpenNuevaUbicacion = () => {
    setEditingUbicacion(null);
    setUbForm({ nombre: '', tipo: 'SITIO', direccion: '', responsable: '' });
    setShowUbicacionModal(true);
  };

  // Abrir modal de editar ubicación
  const handleOpenEditarUbicacion = (ub) => {
    setEditingUbicacion(ub);
    setUbForm({
      nombre: ub.nombre || '',
      tipo: ub.tipo || 'SITIO',
      direccion: ub.direccion || '',
      responsable: ub.responsable || ''
    });
    setShowUbicacionModal(true);
  };

  // Guardar ubicación (Crear / Editar)
  const handleSaveUbicacion = async (e) => {
    e.preventDefault();
    if (!ubForm.nombre.trim()) {
      alert('El nombre de la ubicación es obligatorio.');
      return;
    }
    const payload = {
      nombre: ubForm.nombre.trim(),
      tipo: ubForm.tipo,
      direccion: ubForm.direccion.trim(),
      responsable: ubForm.responsable.trim()
    };
    try {
      if (editingUbicacion) {
        await apiUpdateInventarioItem('ubicacion', editingUbicacion.id, payload);
      } else {
        await apiCreateInventarioItem('ubicacion', payload);
      }
      setUbForm({ nombre: '', tipo: 'SITIO', direccion: '', responsable: '' });
      setEditingUbicacion(null);
      setShowUbicacionModal(false);
      await loadData();
    } catch (err) {
      alert('Error al guardar ubicación: ' + err.message);
    }
  };

  // Eliminar ubicación
  const handleDeleteUbicacion = async (id) => {
    const ubicacionTarget = ubicaciones.find(u => u.id === id);
    if (!ubicacionTarget) return;

    if (ubicaciones.length <= 1) {
      alert('Debe existir al menos una ubicación registrada en el sistema.');
      return;
    }

    const equiposAsignados = articulos.filter(a => a.ultimaUbicacionId === id);
    if (equiposAsignados.length > 0) {
      const almacénFallback = ubicaciones.find(u => u.id !== id && u.tipo === 'ALMACEN') || ubicaciones.find(u => u.id !== id);
      if (window.confirm(`La ubicación "${ubicacionTarget.nombre}" tiene ${equiposAsignados.length} equipo(s) asignados.\n\n¿Deseas reasignarlos automáticamente a "${almacénFallback.nombre}" y eliminar la ubicación?`)) {
        try {
          await apiDeleteInventarioItem('ubicacion', id);
        } catch (err) {
          console.warn('Error al eliminar ubicación en backend:', err.message);
        }
        setArticulos(prev => prev.map(a => a.ultimaUbicacionId === id ? { ...a, ultimaUbicacionId: almacénFallback.id } : a));
        setUbicaciones(prev => prev.filter(u => u.id !== id));
        if (ubicacionFilter === id) setUbicacionFilter('TODAS');
      }
    } else {
      if (window.confirm(`¿Estás seguro de eliminar la ubicación "${ubicacionTarget.nombre}"?`)) {
        try {
          await apiDeleteInventarioItem('ubicacion', id);
        } catch (err) {
          console.warn('Error al eliminar ubicación en backend:', err.message);
        }
        setUbicaciones(prev => prev.filter(u => u.id !== id));
        if (ubicacionFilter === id) setUbicacionFilter('TODAS');
      }
    }
  };

  // Añadir nueva categoría desde el gestor
  const handleAddCategoria = async (e) => {
    e.preventDefault();
    const cat = newCatName.trim();
    if (!cat) return;
    if (categorias.includes(cat)) {
      alert('Esa categoría ya existe.');
      return;
    }
    try {
      await apiCreateInventarioItem('categoria', { nombre: cat });
    } catch (err) {
      console.warn('Error al crear categoría en backend:', err.message);
    }
    setCategorias(prev => [...prev, cat]);
    setNewCatName('');
  };

  // Editar categoría en el gestor
  const handleSaveEditCat = (index) => {
    const newName = editingCatName.trim();
    if (!newName) return;
    const oldName = categorias[index];

    setCategorias(prev => prev.map((c, i) => i === index ? newName : c));
    setArticulos(prev => prev.map(art => art.categoria === oldName ? { ...art, categoria: newName } : art));

    setEditingCatIndex(null);
    setEditingCatName('');
  };

  // Eliminar categoría
  const handleDeleteCat = (catName) => {
    if (categorias.length <= 1) {
      alert('Debe existir al menos una categoría.');
      return;
    }
    if (window.confirm(`¿Deseas eliminar la categoría "${catName}"?`)) {
      setCategorias(prev => prev.filter(c => c !== catName));
      if (categoriaFilter === catName) setCategoriaFilter('TODAS');
    }
  };

  // Eliminar artículo
  const handleDeleteArticulo = async (id) => {
    if (window.confirm('¿Estás seguro de eliminar este artículo del inventario?')) {
      try {
        await apiDeleteInventarioItem('articulo', id);
      } catch (err) {
        alert('Error al eliminar: ' + err.message);
        return;
      }
      await loadData();
    }
  };

  // Recargar datos desde Supabase
  const handleRecargar = () => loadData();

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* ── ESTADO DE CARGA / ERROR ── */}
      {loading && (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <RefreshCw size={24} className="animate-spin mr-3" />
          <span className="font-semibold">Cargando inventario desde Supabase...</span>
        </div>
      )}
      {error && !loading && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 flex items-center gap-4">
          <AlertTriangle size={22} className="text-rose-500 flex-shrink-0" />
          <div>
            <p className="font-bold text-rose-700">Error al cargar datos</p>
            <p className="text-rose-600 text-sm mt-0.5">{error}</p>
          </div>
          <button onClick={handleRecargar} className="ml-auto text-xs font-bold bg-rose-100 hover:bg-rose-200 text-rose-700 px-3 py-1.5 rounded-lg transition-all">
            Reintentar
          </button>
        </div>
      )}
      {!loading && (
        <>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl text-white shadow-md shadow-emerald-500/20">
              <Boxes size={24} />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">Sistema de Inventario & Trazabilidad</h1>
              <p className="text-slate-500 text-xs sm:text-sm font-medium mt-0.5">
                Control de entradas, salidas, gestión de ubicaciones y registro de último uso.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowCategoriaModal(true)}
            className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all"
            title="Gestionar Categorías"
          >
            <FolderPlus size={16} className="text-slate-500" />
            Categorías
          </button>

          <button
            onClick={() => {
              setMovForm({
                articuloId: articulos[0]?.id || '',
                tipoMovimiento: 'SALIDA',
                origenId: ubicaciones[0]?.id || '',
                destinoId: ubicaciones[1]?.id || '',
                responsable: '',
                observaciones: ''
              });
              setShowMovimientoModal(true);
            }}
            className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-blue-500/20 transition-all hover:scale-[1.02]"
          >
            <ArrowUpRight size={16} />
            Registrar Salida / Entrada
          </button>

          <button
            onClick={() => {
              setEditingArticulo(null);
              setIsAddingNewCatInModal(false);
              setNuevaCatInput('');
              setArtForm({
                codigo: `EQ-${Math.floor(100 + Math.random() * 900)}`,
                nombre: '',
                categoria: categorias[0] || 'Equipos de Medición',
                descripcion: '',
                numSerie: '',
                estado: 'DISPONIBLE',
                ultimaUbicacionId: ubicaciones[0]?.id || '',
                ultimoResponsable: 'Almacén Central'
              });
              setShowArticuloModal(true);
            }}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-sm transition-all"
          >
            <Plus size={16} />
            Nuevo Equipo
          </button>
        </div>
      </div>

      {/* ── METRICAS / KPIS (3 ESTADOS) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center flex-shrink-0">
            <Package size={22} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Equipos</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{kpis.total}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 size={22} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Disponible</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{kpis.disponibles}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <MapPin size={22} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">En Uso</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{kpis.enUso}</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center flex-shrink-0">
            <XCircle size={22} />
          </div>
          <div>
            <p className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">Dado de Baja</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{kpis.baja}</p>
          </div>
        </div>
      </div>

      {/* ── PESTAÑAS SUB-TAB ── */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveSubTab('articulos')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap ${
              activeSubTab === 'articulos'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Package size={16} />
            Catálogo de Equipos ({filteredArticulos.length})
          </button>

          <button
            onClick={() => setActiveSubTab('movimientos')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap ${
              activeSubTab === 'movimientos'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History size={16} />
            Historial de Movimientos ({movimientos.length})
          </button>

          <button
            onClick={() => setActiveSubTab('ubicaciones')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap ${
              activeSubTab === 'ubicaciones'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Building2 size={16} />
            Ubicaciones ({ubicaciones.length})
          </button>
        </div>

        <button
          onClick={handleRecargar}
          disabled={loading}
          className="text-xs font-semibold text-slate-400 hover:text-slate-600 flex items-center gap-1.5 px-2 py-1 rounded hover:bg-slate-100 disabled:opacity-50"
          title="Recargar datos desde Supabase"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Recargar
        </button>
      </div>

      {/* ── TABLA / CONTENIDO DE ARTICULOS ── */}
      {activeSubTab === 'articulos' && (
        <div className="space-y-4">
          {/* BARRA DE FILTROS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <div className="relative">
              <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar código, equipo, técnico..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>

            <div>
              <select
                value={estadoFilter}
                onChange={e => setEstadoFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-700 focus:outline-none focus:border-blue-500"
              >
                <option value="TODOS">Todos los Estados</option>
                <option value="DISPONIBLE">Disponible</option>
                <option value="EN_USO">En Uso</option>
                <option value="BAJA">Dado de Baja</option>
              </select>
            </div>

            <div>
              <select
                value={categoriaFilter}
                onChange={e => setCategoriaFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-700 focus:outline-none focus:border-blue-500"
              >
                <option value="TODAS">Todas las Categorías</option>
                {categorias.map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div>
              <select
                value={ubicacionFilter}
                onChange={e => setUbicacionFilter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-700 focus:outline-none focus:border-blue-500"
              >
                <option value="TODAS">Todas las Ubicaciones</option>
                {ubicaciones.map(ub => (
                  <option key={ub.id} value={ub.id}>{ub.nombre}</option>
                ))}
              </select>
            </div>
          </div>

          {/* TABLA PRINCIPAL */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="px-6 py-4">Equipo / Código</th>
                    <th className="px-4 py-4">Estado</th>
                    <th className="px-6 py-4 bg-emerald-50/40 text-emerald-800">Último Lugar de Uso</th>
                    <th className="px-4 py-4">Responsable</th>
                    <th className="px-4 py-4">Fecha Movimiento</th>
                    <th className="px-6 py-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredArticulos.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-slate-400">
                        <Package size={36} className="mx-auto mb-2 opacity-40" />
                        <p className="font-semibold">No se encontraron equipos</p>
                        <p className="text-xs text-slate-400 mt-1">Intenta ajustando los filtros de búsqueda</p>
                      </td>
                    </tr>
                  ) : (
                    filteredArticulos.map(art => {
                      const estInfo = ESTADOS[art.estado] || ESTADOS.DISPONIBLE;
                      const IconEst = estInfo.icon;
                      const ubicacionActual = ubicaciones.find(u => u.id === art.ultimaUbicacionId) || ubicaciones.find(u => u.nombre === art.ultimaUbicacionId);
                      const almacénCentral = ubicaciones.find(u => u.tipo === 'ALMACEN') || ubicaciones[0];
                      const nombreUbicacion = ubicacionActual ? ubicacionActual.nombre : (almacénCentral ? almacénCentral.nombre : 'Almacén Central ECG');

                      return (
                        <tr key={art.id} className="hover:bg-slate-50/80 transition-colors">
                          {/* Código y Nombre */}
                          <td className="px-6 py-4">
                            <div className="flex items-start gap-3">
                              <div className="p-2 bg-slate-100 text-slate-700 rounded-lg font-mono text-xs font-bold mt-0.5">
                                {art.codigo}
                              </div>
                              <div>
                                <p className="font-bold text-slate-900 leading-snug">{art.nombre}</p>
                                <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">{art.categoria}</span>
                                  {art.numSerie && art.numSerie !== 'N/A' && (
                                    <>
                                      <span>•</span>
                                      <span>S/N: {art.numSerie}</span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Estado */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${estInfo.color}`}>
                              <IconEst size={13} />
                              {estInfo.label}
                            </span>
                          </td>

                          {/* ÚLTIMO LUGAR DE USO */}
                          <td className="px-6 py-4 bg-emerald-50/20">
                            <div className="flex items-center gap-2">
                              <MapPin size={16} className="text-emerald-600 flex-shrink-0" />
                              <div>
                                <p className="font-extrabold text-slate-800 text-xs sm:text-sm">
                                  {nombreUbicacion}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Responsable */}
                          <td className="px-4 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                              <User size={14} className="text-slate-400" />
                              {art.ultimoResponsable || 'No asignado'}
                            </div>
                          </td>

                          {/* Fecha */}
                          <td className="px-4 py-4 whitespace-nowrap text-xs text-slate-500 font-medium">
                            {art.ultimoUsoFecha ? new Date(art.ultimoUsoFecha).toLocaleDateString('es-MX', {
                              day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                            }) : '—'}
                          </td>

                          {/* Botones de Acción */}
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              {/* Check-Out (Salida) */}
                              {art.estado === 'DISPONIBLE' && (
                                <button
                                  onClick={() => handleOpenMovimiento(art, 'SALIDA')}
                                  className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold transition-all flex items-center gap-1"
                                  title="Registrar salida"
                                >
                                  <ArrowUpRight size={14} />
                                  Salida
                                </button>
                              )}

                              {/* Check-In (Entrada) */}
                              {art.estado === 'EN_USO' && (
                                <button
                                  onClick={() => handleOpenMovimiento(art, 'ENTRADA')}
                                  className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-bold transition-all flex items-center gap-1"
                                  title="Registrar retorno"
                                >
                                  <ArrowDownLeft size={14} />
                                  Entrada
                                </button>
                              )}

                              {/* Ver Ficha / Código QR */}
                              <button
                                onClick={() => {
                                  setSelectedArticulo(art);
                                  setShowQRModal(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                                title="Código QR / Ficha"
                              >
                                <QrCode size={16} />
                              </button>

                              {/* Ver Historial del Equipo */}
                              <button
                                onClick={() => {
                                  setSelectedArticulo(art);
                                  setShowDetailModal(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="Ver trazabilidad (Quién, Cuándo, En Dónde)"
                              >
                                <Eye size={16} />
                              </button>

                              {/* Editar Todo */}
                              <button
                                onClick={() => {
                                  setEditingArticulo(art);
                                  setIsAddingNewCatInModal(false);
                                  setNuevaCatInput('');
                                  setArtForm({ ...art });
                                  setShowArticuloModal(true);
                                }}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                                title="Editar todo el equipo"
                              >
                                <Edit3 size={16} />
                              </button>

                              {/* Eliminar */}
                              <button
                                onClick={() => handleDeleteArticulo(art.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                title="Eliminar"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── HISTORIAL DE MOVIMIENTOS (QUIÉN, CUÁNDO Y EN DÓNDE) ── */}
      {activeSubTab === 'movimientos' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-extrabold text-slate-900 text-lg flex items-center gap-2">
                <History className="text-blue-600" size={22} />
                Historial de Uso del Inventario
              </h3>
              <p className="text-slate-500 text-xs font-medium mt-0.5">
                Consulta rápida de <strong>Quién lo usó</strong>, <strong>Cuándo se usó</strong> y <strong>En dónde</strong> se ocupó.
              </p>
            </div>
            <span className="px-3 py-1 bg-slate-100 text-slate-700 font-bold text-xs rounded-full">
              {movimientos.length} registro(s)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="px-4 py-3">Equipo / Herramienta</th>
                  <th className="px-4 py-3 bg-blue-50/50 text-blue-900">👤 ¿Quién lo usó?</th>
                  <th className="px-4 py-3 bg-emerald-50/50 text-emerald-900">📍 ¿En dónde?</th>
                  <th className="px-4 py-3">🕒 ¿Cuándo se usó?</th>
                  <th className="px-4 py-3">Movimiento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm font-medium">
                {movimientos.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-10 text-slate-400">
                      No hay historial de uso registrado.
                    </td>
                  </tr>
                ) : (
                  movimientos.map(mov => {
                    const art = articulos.find(a => a.id === mov.articuloId);
                    const dest = ubicaciones.find(u => u.id === mov.destinoId);
                    const isSalida = mov.tipoMovimiento === 'SALIDA';

                    return (
                      <tr key={mov.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Equipo */}
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">
                            {art ? art.nombre : 'Equipo descontinuado'}
                          </div>
                          {art && (
                            <span className="font-mono text-[11px] text-slate-400">[{art.codigo}]</span>
                          )}
                        </td>

                        {/* QUIÉN LO USÓ */}
                        <td className="px-4 py-3 bg-blue-50/20 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5 text-blue-900">
                            <User size={14} className="text-blue-600 flex-shrink-0" />
                            {mov.responsable}
                          </div>
                        </td>

                        {/* EN DÓNDE */}
                        <td className="px-4 py-3 bg-emerald-50/20 font-bold text-slate-900">
                          <div className="flex items-center gap-1.5 text-emerald-900">
                            <MapPin size={14} className="text-emerald-600 flex-shrink-0" />
                            {dest?.nombre || 'Ubicación Desconocida'}
                          </div>
                        </td>

                        {/* CUÁNDO SE USÓ */}
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                          <div className="flex items-center gap-1.5">
                            <Clock size={14} className="text-slate-400 flex-shrink-0" />
                            {new Date(mov.fechaMovimiento).toLocaleString('es-MX', {
                              day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                            })}
                          </div>
                        </td>

                        {/* Tipo de Movimiento */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                            isSalida ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {mov.tipoMovimiento}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── GESTIÓN COMPLETA DE UBICACIONES (CREAR, EDITAR, ELIMINAR, FILTRAR) ── */}
      {activeSubTab === 'ubicaciones' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">Gestión de Ubicaciones</h3>
              <p className="text-slate-500 text-xs mt-0.5">
                Crea, edita o elimina las ubicaciones, almacenes y sitios de trabajo para asignar equipos.
              </p>
            </div>
            <button
              onClick={handleOpenNuevaUbicacion}
              className="flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all"
            >
              <Plus size={16} />
              Nueva Ubicación
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ubicaciones.map(ub => {
              const equiposEnUbicacion = articulos.filter(a => a.ultimaUbicacionId === ub.id);
              const isAlmacen = ub.tipo === 'ALMACEN';

              return (
                <div key={ub.id} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between space-y-4 hover:border-slate-300 transition-all">
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className={`p-2.5 rounded-xl text-white ${isAlmacen ? 'bg-emerald-600' : 'bg-blue-600'}`}>
                          {isAlmacen ? <Warehouse size={20} /> : <Building2 size={20} />}
                        </div>
                        <div>
                          <h4 className="font-extrabold text-slate-900 text-sm leading-snug">{ub.nombre}</h4>
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            {ub.tipo === 'ALMACEN' ? 'Almacén Central' : ub.tipo === 'SITIO' ? 'Sitio de Trabajo' : ub.tipo === 'CLIENTE' ? 'Cliente' : 'Taller / Lab'}
                          </span>
                        </div>
                      </div>

                      {/* Botones Editar & Eliminar Ubicación */}
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEditarUbicacion(ub)}
                          className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Editar ubicación"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          onClick={() => handleDeleteUbicacion(ub.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          title="Eliminar ubicación"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    {ub.direccion && (
                      <p className="text-xs text-slate-500 mt-3 flex items-start gap-1.5">
                        <MapPin size={14} className="text-slate-400 flex-shrink-0 mt-0.5" />
                        {ub.direccion}
                      </p>
                    )}

                    {ub.responsable && (
                      <p className="text-xs text-slate-600 font-semibold mt-1.5 flex items-center gap-1.5">
                        <User size={14} className="text-slate-400 flex-shrink-0" />
                        Encargado: {ub.responsable}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="px-2.5 py-1 bg-slate-100 text-slate-700 font-bold rounded-full text-[11px]">
                      {equiposEnUbicacion.length} equipo(s)
                    </span>
                    <button
                      onClick={() => {
                        setUbicacionFilter(ub.id);
                        setActiveSubTab('articulos');
                      }}
                      className="text-blue-600 font-bold hover:underline flex items-center gap-1"
                    >
                      Ver Equipos →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── MODAL: NUEVO / EDITAR EQUIPO ── */}
      {showArticuloModal && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base">
                {editingArticulo ? 'Editar Equipo (Completo)' : 'Registrar Nuevo Equipo'}
              </h3>
              <button onClick={() => setShowArticuloModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveArticulo} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Código / SKU *</label>
                  <input
                    type="text"
                    required
                    value={artForm.codigo}
                    onChange={e => setArtForm({ ...artForm, codigo: e.target.value })}
                    placeholder="Ej. EQ-TEL-01"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Categoría</label>
                  {!isAddingNewCatInModal ? (
                    <div className="flex gap-1">
                      <select
                        value={artForm.categoria}
                        onChange={e => {
                          if (e.target.value === '__NUEVA__') {
                            setIsAddingNewCatInModal(true);
                          } else {
                            setArtForm({ ...artForm, categoria: e.target.value });
                          }
                        }}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                      >
                        {categorias.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                        <option value="__NUEVA__">+ Crear Nueva Categoría...</option>
                      </select>
                    </div>
                  ) : (
                    <div className="flex gap-1">
                      <input
                        type="text"
                        autoFocus
                        required
                        placeholder="Nombre nueva categoría..."
                        value={nuevaCatInput}
                        onChange={e => setNuevaCatInput(e.target.value)}
                        className="w-full px-3 py-2 bg-blue-50 border border-blue-300 rounded-xl text-xs sm:text-sm font-semibold text-blue-900 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => { setIsAddingNewCatInModal(false); setNuevaCatInput(''); }}
                        className="p-2 text-slate-400 hover:text-slate-600 rounded-lg"
                        title="Cancelar nueva categoría"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Nombre del Equipo / Herramienta *</label>
                <input
                  type="text"
                  required
                  value={artForm.nombre}
                  onChange={e => setArtForm({ ...artForm, nombre: e.target.value })}
                  placeholder="Ej. Telurómetro Fluke 1625-2"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Número de Serie</label>
                  <input
                    type="text"
                    value={artForm.numSerie}
                    onChange={e => setArtForm({ ...artForm, numSerie: e.target.value })}
                    placeholder="Ej. FLK-99821"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Estado de Uso *</label>
                  <select
                    value={artForm.estado}
                    onChange={e => setArtForm({ ...artForm, estado: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:border-blue-500"
                  >
                    <option value="DISPONIBLE">Disponible</option>
                    <option value="EN_USO">En Uso</option>
                    <option value="BAJA">Dado de Baja</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Ubicación Actual</label>
                  <select
                    value={artForm.ultimaUbicacionId}
                    onChange={e => setArtForm({ ...artForm, ultimaUbicacionId: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                  >
                    {ubicaciones.map(ub => (
                      <option key={ub.id} value={ub.id}>{ub.nombre}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Responsable Actual</label>
                  <input
                    type="text"
                    value={artForm.ultimoResponsable || ''}
                    onChange={e => setArtForm({ ...artForm, ultimoResponsable: e.target.value })}
                    placeholder="Ej. Almacén Central / Técnico"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Descripción / Especificaciones</label>
                <textarea
                  rows={3}
                  value={artForm.descripcion}
                  onChange={e => setArtForm({ ...artForm, descripcion: e.target.value })}
                  placeholder="Detalles técnicos, estado de conservación, accesorios..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowArticuloModal(false)}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-slate-900/20"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: GESTIONAR CATEGORÍAS ── */}
      {showCategoriaModal && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <FolderPlus size={18} className="text-blue-600" />
                Gestionar Categorías
              </h3>
              <button onClick={() => setShowCategoriaModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <form onSubmit={handleAddCategoria} className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="Nueva categoría..."
                  value={newCatName}
                  onChange={e => setNewCatName(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold"
                >
                  Agregar
                </button>
              </form>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Categorías Activas ({categorias.length})</p>
                {categorias.map((cat, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs">
                    {editingCatIndex === idx ? (
                      <div className="flex items-center gap-2 flex-1 mr-2">
                        <input
                          type="text"
                          value={editingCatName}
                          onChange={e => setEditingCatName(e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-blue-400 rounded text-xs font-bold"
                        />
                        <button onClick={() => handleSaveEditCat(idx)} className="p-1 text-emerald-600 font-bold">
                          <Check size={16} />
                        </button>
                        <button onClick={() => setEditingCatIndex(null)} className="p-1 text-slate-400">
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="font-bold text-slate-800">{cat}</span>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => { setEditingCatIndex(idx); setEditingCatName(cat); }}
                            className="p-1 text-slate-400 hover:text-blue-600 rounded"
                            title="Editar nombre categoría"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            onClick={() => handleDeleteCat(cat)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded"
                            title="Eliminar categoría"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 text-right">
              <button
                onClick={() => setShowCategoriaModal(false)}
                className="px-4 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: REGISTRAR MOVIMIENTO (CHECK-IN / CHECK-OUT) ── */}
      {showMovimientoModal && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <ArrowRightLeft className="text-blue-600" size={18} />
                Registrar Movimiento de Inventario
              </h3>
              <button onClick={() => setShowMovimientoModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveMovimiento} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Tipo de Movimiento *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMovForm({ ...movForm, tipoMovimiento: 'SALIDA' })}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      movForm.tipoMovimiento === 'SALIDA'
                        ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <ArrowUpRight size={14} />
                    Salida
                  </button>

                  <button
                    type="button"
                    onClick={() => setMovForm({ ...movForm, tipoMovimiento: 'ENTRADA' })}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      movForm.tipoMovimiento === 'ENTRADA'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-500/20'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <ArrowDownLeft size={14} />
                    Entrada (Retorno)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Seleccionar Equipo / Herramienta *</label>
                <select
                  required
                  value={movForm.articuloId}
                  onChange={e => setMovForm({ ...movForm, articuloId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                >
                  <option value="">-- Seleccionar Equipo --</option>
                  {articulos.map(art => (
                    <option key={art.id} value={art.id}>
                      [{art.codigo}] {art.nombre} — ({ESTADOS[art.estado]?.label})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Ubicación Origen</label>
                  <select
                    value={movForm.origenId}
                    onChange={e => setMovForm({ ...movForm, origenId: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                  >
                    {ubicaciones.map(ub => (
                      <option key={ub.id} value={ub.id}>{ub.nombre}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-blue-600 uppercase tracking-wider mb-1">Ubicación Destino *</label>
                  <select
                    required
                    value={movForm.destinoId}
                    onChange={e => setMovForm({ ...movForm, destinoId: e.target.value })}
                    className="w-full px-3 py-2 bg-blue-50/50 border border-blue-200 rounded-xl text-xs sm:text-sm font-bold text-blue-900 focus:outline-none focus:border-blue-500"
                  >
                    {ubicaciones.map(ub => (
                      <option key={ub.id} value={ub.id}>{ub.nombre}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">¿Quién lo usó / Responsable? *</label>
                <input
                  type="text"
                  required
                  value={movForm.responsable}
                  onChange={e => setMovForm({ ...movForm, responsable: e.target.value })}
                  placeholder="Ej. Ing. Carlos Mendoza"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Notas del movimiento</label>
                <textarea
                  rows={2}
                  value={movForm.observaciones}
                  onChange={e => setMovForm({ ...movForm, observaciones: e.target.value })}
                  placeholder="Observaciones de entrega..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500 resize-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowMovimientoModal(false)}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-blue-500/20"
                >
                  Confirmar Movimiento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: CREAR / EDITAR UBICACIÓN COMPLETA ── */}
      {showUbicacionModal && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <Building2 size={18} className="text-blue-600" />
                {editingUbicacion ? 'Editar Ubicación' : 'Registrar Nueva Ubicación'}
              </h3>
              <button onClick={() => { setShowUbicacionModal(false); setEditingUbicacion(null); }} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveUbicacion} className="p-6 space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Nombre de la Ubicación *</label>
                <input
                  type="text"
                  required
                  value={ubForm.nombre}
                  onChange={e => setUbForm({ ...ubForm, nombre: e.target.value })}
                  placeholder="Ej. Planta Apodaca / Subestación Central"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Tipo de Ubicación</label>
                <select
                  value={ubForm.tipo}
                  onChange={e => setUbForm({ ...ubForm, tipo: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                >
                  <option value="SITIO">Sitio de Trabajo / Obra</option>
                  <option value="ALMACEN">Almacén Central / Bodega</option>
                  <option value="TALLER">Taller / Laboratorio</option>
                  <option value="CLIENTE">Instalaciones del Cliente</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Dirección / Ubicación Física</label>
                <input
                  type="text"
                  value={ubForm.direccion}
                  onChange={e => setUbForm({ ...ubForm, direccion: e.target.value })}
                  placeholder="Ej. Parque Industrial Apodaca, NL"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">Encargado / Responsable</label>
                <input
                  type="text"
                  value={ubForm.responsable}
                  onChange={e => setUbForm({ ...ubForm, responsable: e.target.value })}
                  placeholder="Ej. Ing. Juan Pérez"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => { setShowUbicacionModal(false); setEditingUbicacion(null); }}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs sm:text-sm font-bold"
                >
                  {editingUbicacion ? 'Guardar Cambios' : 'Crear Ubicación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: DETALLE Y TRAZABILIDAD (QUIÉN, CUÁNDO Y EN DÓNDE) ── */}
      {showDetailModal && selectedArticulo && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="px-3 py-1 bg-slate-100 font-mono font-bold text-xs rounded-lg text-slate-700">
                  {selectedArticulo.codigo}
                </div>
                <h3 className="font-extrabold text-slate-900 text-base">{selectedArticulo.nombre}</h3>
              </div>
              <button onClick={() => setShowDetailModal(false)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-5 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400 font-medium">Estado y Trazabilidad</span>
                  <span className={`px-3 py-1 rounded-full text-xs font-extrabold border ${ESTADOS[selectedArticulo.estado]?.color}`}>
                    {ESTADOS[selectedArticulo.estado]?.label}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs pt-2 border-t border-white/10 text-slate-300">
                  <div>
                    <span className="text-blue-400 font-bold">👤 ¿Quién lo usó?</span>
                    <p className="font-bold text-white mt-0.5">{selectedArticulo.ultimoResponsable || 'No asignado'}</p>
                  </div>
                  <div>
                    <span className="text-emerald-400 font-bold">📍 ¿En dónde?</span>
                    <p className="font-bold text-white mt-0.5">
                      {ubicaciones.find(u => u.id === selectedArticulo.ultimaUbicacionId)?.nombre || 'Sin definir'}
                    </p>
                  </div>
                  <div>
                    <span className="text-amber-400 font-bold">🕒 ¿Cuándo se usó?</span>
                    <p className="font-bold text-white mt-0.5">
                      {selectedArticulo.ultimoUsoFecha ? new Date(selectedArticulo.ultimoUsoFecha).toLocaleString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-extrabold text-slate-900 text-sm mb-3 flex items-center gap-2">
                  <History size={16} className="text-blue-600" />
                  Histórico de Registros de Uso
                </h4>

                <div className="space-y-2">
                  {movimientos.filter(m => m.articuloId === selectedArticulo.id).length === 0 ? (
                    <p className="text-xs text-slate-400 italic">No hay historial registrado para este equipo.</p>
                  ) : (
                    movimientos
                      .filter(m => m.articuloId === selectedArticulo.id)
                      .map(m => {
                        const dest = ubicaciones.find(u => u.id === m.destinoId);
                        return (
                          <div key={m.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 text-xs space-y-1">
                            <div className="flex items-center justify-between font-bold text-slate-900">
                              <span>👤 Responsable: <strong className="text-blue-700">{m.responsable}</strong></span>
                              <span className="text-slate-400 font-normal">
                                {new Date(m.fechaMovimiento).toLocaleString('es-MX')}
                              </span>
                            </div>
                            <p className="text-slate-600">📍 Ubicación: <strong>{dest?.nombre || 'Almacén'}</strong></p>
                            {m.observaciones && <p className="text-slate-400 italic">"{m.observaciones}"</p>}
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: CÓDIGO QR / FICHA ── */}
      {showQRModal && selectedArticulo && (
        <div className="fixed inset-0 z-[400] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-sm overflow-hidden text-center">
            <div className="p-6 space-y-4">
              <div className="inline-flex p-3 bg-slate-100 rounded-2xl text-slate-800">
                <QrCode size={90} />
              </div>

              <div>
                <span className="px-3 py-1 bg-slate-100 text-slate-800 font-mono font-bold text-xs rounded-lg">
                  {selectedArticulo.codigo}
                </span>
                <h3 className="font-extrabold text-slate-900 text-base mt-2">{selectedArticulo.nombre}</h3>
                <p className="text-xs text-slate-400 mt-1">{selectedArticulo.categoria}</p>
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-left text-xs space-y-1 text-slate-600">
                <p><strong>Ubicación Actual:</strong> {ubicaciones.find(u => u.id === selectedArticulo.ultimaUbicacionId)?.nombre || 'N/A'}</p>
                <p><strong>Último Responsable:</strong> {selectedArticulo.ultimoResponsable || 'N/A'}</p>
              </div>

              <button
                onClick={() => setShowQRModal(false)}
                className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-bold text-xs"
              >
                Cerrar Ficha
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
