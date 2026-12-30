import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  CalendarCheck, Clock, LogIn, LogOut, Plus, Edit2, Trash2,
  Search, Download, RefreshCw, ShieldCheck, Lock, User, Users,
  ChevronLeft, ChevronRight, CheckCircle2, AlertCircle, X,
  Calendar, History, Check,
} from 'lucide-react';
import {
  apiGetPersonalAsistencia,
  apiGetAsistencias,
  apiAdminCreateAsistencia,
  apiAdminUpdateAsistencia,
  apiAdminDeleteAsistencia,
} from '../../utils/api';

/* ─── Helpers de Fecha y Hora (hora local, sin desfase UTC) ─── */
const toLocalISODate = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const addDays = (isoDate, delta) => {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return toLocalISODate(dt);
};

const formatFechaLarga = (isoDate) => {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const parseHoraToMinutes = (horaStr) => {
  if (!horaStr) return null;
  const match = String(horaStr).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?|am|pm)?/i);
  if (!match) return null;
  let hh = parseInt(match[1], 10);
  const mm = parseInt(match[2], 10);
  const meridian = match[4];
  if (meridian) {
    const isPM = /p/i.test(meridian);
    if (isPM && hh < 12) hh += 12;
    if (!isPM && hh === 12) hh = 0;
  }
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
};

const toTimeInputValue = (horaStr) => {
  const mins = parseHoraToMinutes(horaStr);
  if (mins === null) return '09:00';
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
};

const formatHora12 = (horaStr) => {
  const mins = parseHoraToMinutes(horaStr);
  if (mins === null) return horaStr || '—';
  const h24 = Math.floor(mins / 60);
  const mm = String(mins % 60).padStart(2, '0');
  const period = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${mm} ${period}`;
};

const calcWorkedMinutes = (entrada, salida) => {
  if (!entrada?.hora || !salida?.hora) return null;
  const mIn = parseHoraToMinutes(entrada.hora);
  const mOut = parseHoraToMinutes(salida.hora);
  if (mIn === null || mOut === null || mOut < mIn) return null;
  return mOut - mIn;
};

const formatDuration = (totalMinutes) => {
  if (totalMinutes === null || totalMinutes === undefined) return '—';
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
};

const ROL_BADGE = {
  3: { label: 'Super Admin',   cls: 'bg-purple-100 text-purple-700 border-purple-200' },
  2: { label: 'Administrador', cls: 'bg-blue-100 text-blue-700 border-blue-200'       },
  1: { label: 'Trabajador',    cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
};

const getRolBadge = (nivel) => ROL_BADGE[nivel >= 3 ? 3 : nivel >= 2 ? 2 : 1];

/* ─── Modal: Poner / Registrar Asistencia (Solo Superadmin) ─── */
const RegistrarAsistenciaModal = ({ personal, defaultValues, onClose, onSaved }) => {
  const nowHHMM = toTimeInputValue(new Date().toTimeString().split(' ')[0]);
  const [usuarioId, setUsuarioId]   = useState(defaultValues?.usuario_id || (personal[0]?.id || ''));
  const [fecha, setFecha]           = useState(defaultValues?.fecha || toLocalISODate());
  const [modo, setModo]             = useState(defaultValues?.tipo || 'entrada'); // 'entrada' | 'salida' | 'ambos'
  const [horaEntrada, setHoraEntrada] = useState(defaultValues?.hora || (defaultValues?.tipo === 'salida' ? '09:00' : nowHHMM));
  const [horaSalida, setHoraSalida]   = useState(defaultValues?.hora || '18:00');
  const [overwrite, setOverwrite]   = useState(true);
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!usuarioId) return setError('Selecciona un trabajador o administrador.');
    if (!fecha) return setError('Selecciona una fecha.');

    const persona = personal.find((p) => String(p.id) === String(usuarioId));
    const nombre = persona?.nombre || 'Colaborador';

    setSaving(true);
    try {
      if (modo === 'ambos') {
        await apiAdminCreateAsistencia({
          usuario_id: usuarioId,
          usuario_nombre: nombre,
          tipo: 'entrada',
          fecha,
          hora: `${horaEntrada}:00`,
          overwrite,
        });
        await apiAdminCreateAsistencia({
          usuario_id: usuarioId,
          usuario_nombre: nombre,
          tipo: 'salida',
          fecha,
          hora: `${horaSalida}:00`,
          overwrite,
        });
      } else {
        await apiAdminCreateAsistencia({
          usuario_id: usuarioId,
          usuario_nombre: nombre,
          tipo: modo,
          fecha,
          hora: `${modo === 'entrada' ? horaEntrada : horaSalida}:00`,
          overwrite,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[450] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/55 backdrop-blur-sm" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md z-10 overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center">
              <CalendarCheck size={16} />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-800 text-sm">Poner / Registrar Asistencia</h3>
              <p className="text-[11px] text-purple-600 font-semibold">Acción exclusiva de Super Administrador</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200/70 transition-colors">
            <X size={16} className="text-slate-500" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl px-3.5 py-2.5">
              <AlertCircle size={15} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Selección de persona */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Trabajador / Administrador
            </label>
            <select
              value={usuarioId}
              onChange={(e) => setUsuarioId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-semibold focus:outline-none focus:bg-white focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
            >
              {personal.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre} ({p.rol})
                </option>
              ))}
            </select>
          </div>

          {/* Fecha */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Fecha
            </label>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-semibold focus:outline-none focus:bg-white focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
              required
            />
          </div>

          {/* Tipo de registro */}
          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
              Tipo de pase
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'entrada', label: 'Entrada', icon: <LogIn size={13} /> },
                { id: 'salida',  label: 'Salida',  icon: <LogOut size={13} /> },
                { id: 'ambos',   label: 'Ambos',   icon: <Clock size={13} /> },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setModo(opt.id)}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                    modo === opt.id
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.icon} {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Hora(s) */}
          <div className={`grid gap-3 ${modo === 'ambos' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {(modo === 'entrada' || modo === 'ambos') && (
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Hora de entrada
                </label>
                <input
                  type="time"
                  value={horaEntrada}
                  onChange={(e) => setHoraEntrada(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-semibold focus:outline-none focus:bg-white focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
                  required
                />
              </div>
            )}
            {(modo === 'salida' || modo === 'ambos') && (
              <div>
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Hora de salida
                </label>
                <input
                  type="time"
                  value={horaSalida}
                  onChange={(e) => setHoraSalida(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-semibold focus:outline-none focus:bg-white focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
                  required
                />
              </div>
            )}
          </div>

          {/* Sobrescribir si existe */}
          <label className="flex items-center gap-2.5 text-xs text-slate-600 font-medium cursor-pointer select-none">
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => setOverwrite(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
            />
            Actualizar automáticamente si ya existe un pase de ese tipo ese día
          </label>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold shadow-sm transition-all disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar asistencia'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ─── Modal: Editar Registro Existente (Solo Superadmin) ─── */
const EditarAsistenciaModal = ({ registro, onClose, onSaved }) => {
  const [fecha, setFecha]   = useState(registro.fecha || toLocalISODate());
  const [tipo, setTipo]     = useState(registro.tipo || 'entrada');
  const [hora, setHora]     = useState(toTimeInputValue(registro.hora));
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await apiAdminUpdateAsistencia(registro.id, {
        fecha,
        tipo,
        hora: `${hora}:00`,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message || 'No se pudo actualizar el registro.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[450] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/55 backdrop-blur-sm" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative bg-white rounded-2xl shadow-2xl border border-slate-100 w-full max-w-md z-10 overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div>
            <h3 className="font-extrabold text-slate-800 text-sm">Editar Registro de Asistencia</h3>
            <p className="text-xs text-slate-500 font-medium mt-0.5">{registro.usuario_nombre}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200/70 transition-colors">
            <X size={16} className="text-slate-500" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl px-3.5 py-2.5">
              <AlertCircle size={15} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Fecha</label>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-semibold focus:outline-none focus:bg-white focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Tipo</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-semibold focus:outline-none focus:bg-white focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
              >
                <option value="entrada">Entrada</option>
                <option value="salida">Salida</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Hora</label>
              <input
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-semibold focus:outline-none focus:bg-white focus:border-purple-400 focus:ring-2 focus:ring-purple-100"
                required
              />
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold shadow-sm transition-all disabled:opacity-50"
          >
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ─── Celda de pase (Entrada o Salida) con controles exclusivos de Superadmin ─── */
const PaseCell = ({
  registro,
  tipo,
  isSuperAdmin,
  onQuickAdd,
  onEdit,
  onDelete,
  confirmDelId,
  setConfirmDelId,
  deletingId,
}) => {
  const isEntrada = tipo === 'entrada';
  const colorCls = isEntrada ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-blue-700 bg-blue-50 border-blue-200';
  const Icon = isEntrada ? LogIn : LogOut;

  if (!registro) {
    return (
      <div className="flex items-center gap-2">
        {isSuperAdmin ? (
          <button
            onClick={onQuickAdd}
            title={`Registrar ${tipo}`}
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-purple-700 bg-slate-50 hover:bg-purple-50 border border-dashed border-slate-300 hover:border-purple-300 px-2.5 py-1 rounded-lg transition-all whitespace-nowrap"
          >
            <Plus size={11} /> {isEntrada ? 'Entrada' : 'Salida'}
          </button>
        ) : (
          <span className="text-xs font-medium text-slate-300">—</span>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 flex-wrap">
      <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg border whitespace-nowrap ${colorCls}`}>
        <Icon size={11} className="flex-shrink-0" />
        {formatHora12(registro.hora)}
      </span>
      {registro.dispositivo === 'panel-superadmin' && (
        <span
          title="Registrado o editado por Super Administrador"
          className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-purple-100 text-purple-700"
        >
          Manual
        </span>
      )}
      {isSuperAdmin && (
        confirmDelId === registro.id ? (
          <div className="inline-flex items-center gap-1">
            <button
              onClick={() => onDelete(registro.id)}
              disabled={deletingId === registro.id}
              className="text-[10px] font-bold bg-red-600 text-white px-2 py-0.5 rounded hover:bg-red-700 disabled:opacity-50"
            >
              {deletingId === registro.id ? '...' : 'Borrar'}
            </button>
            <button
              onClick={() => setConfirmDelId(null)}
              className="text-[10px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded hover:bg-slate-200"
            >
              ✕
            </button>
          </div>
        ) : (
          <div className="inline-flex items-center gap-0.5">
            <button
              onClick={() => onEdit(registro)}
              title={`Editar ${tipo}`}
              className="p-1 rounded-md text-slate-400 hover:text-purple-600 hover:bg-purple-50 transition-colors"
            >
              <Edit2 size={12} />
            </button>
            <button
              onClick={() => setConfirmDelId(registro.id)}
              title={`Eliminar ${tipo}`}
              className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
            >
              <Trash2 size={12} />
            </button>
          </div>
        )
      )}
    </div>
  );
};

/* ─── Componente Principal: AsistenciasSection ─── */
const AsistenciasSection = ({ currentUser }) => {
  const nivel = currentUser?.nivel ?? 0;
  const isSuperAdmin = nivel >= 3;

  const hoy = toLocalISODate();

  // Pestañas: 'diaria' (Pase de lista del día) | 'historial' (Historial por persona / rango)
  const [subTab, setSubTab] = useState('diaria');

  // Datos
  const [personal, setPersonal] = useState([]);
  const [asistenciasDia, setAsistenciasDia] = useState([]);
  const [asistenciasHist, setAsistenciasHist] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Filtros vista diaria
  const [fechaDia, setFechaDia] = useState(hoy);
  const [search, setSearch] = useState('');
  const [rolFilter, setRolFilter] = useState('todos'); // 'todos' | '1' | '2' | '3'
  const [estadoFilter, setEstadoFilter] = useState('todos'); // 'todos' | 'completo' | 'en_turno' | 'ausente'

  // Filtros vista historial
  const [personaHistId, setPersonaHistId] = useState('todos');
  const [fechaInicio, setFechaInicio] = useState(addDays(hoy, -14));
  const [fechaFin, setFechaFin] = useState(hoy);

  // Modales y confirmaciones (solo Superadmin)
  const [registerModal, setRegisterModal] = useState(null); // null | { usuario_id?, fecha?, tipo? }
  const [editModal, setEditModal] = useState(null);         // null | registro
  const [confirmDelId, setConfirmDelId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  // Cargar lista completa de trabajadores y admins
  const loadPersonal = useCallback(async () => {
    try {
      const list = await apiGetPersonalAsistencia();
      setPersonal(list);
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo cargar la lista de personal.');
    }
  }, []);

  // Cargar asistencias del día seleccionado
  const loadDia = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { asistencias, warning } = await apiGetAsistencias({ fecha: fechaDia });
      setAsistenciasDia(asistencias);
      if (warning) setErrorMsg(warning);
    } catch (err) {
      setErrorMsg(err.message || 'Error al cargar las asistencias del día.');
    } finally {
      setLoading(false);
    }
  }, [fechaDia]);

  // Cargar historial por rango / persona
  const loadHistorial = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const { asistencias, warning } = await apiGetAsistencias({
        fechaInicio,
        fechaFin,
        usuarioId: personaHistId !== 'todos' ? personaHistId : undefined,
      });
      setAsistenciasHist(asistencias);
      if (warning) setErrorMsg(warning);
    } catch (err) {
      setErrorMsg(err.message || 'Error al cargar el historial de asistencias.');
    } finally {
      setLoading(false);
    }
  }, [fechaInicio, fechaFin, personaHistId]);

  useEffect(() => {
    loadPersonal();
  }, [loadPersonal]);

  useEffect(() => {
    if (subTab === 'diaria') {
      loadDia();
    } else {
      loadHistorial();
    }
  }, [subTab, loadDia, loadHistorial]);

  const reloadCurrent = () => {
    if (subTab === 'diaria') loadDia();
    else loadHistorial();
  };

  const handleDelete = async (id) => {
    if (!isSuperAdmin) return;
    setDeletingId(id);
    try {
      await apiAdminDeleteAsistencia(id);
      setConfirmDelId(null);
      showToast('Registro de asistencia eliminado.');
      reloadCurrent();
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo eliminar el registro.');
    } finally {
      setDeletingId(null);
    }
  };

  // Mapa rápido de personal por ID
  const personalMap = useMemo(() => {
    const map = {};
    personal.forEach((p) => { map[String(p.id)] = p; });
    return map;
  }, [personal]);

  // Filas combinadas de la Vista Diaria (todo el personal + sus registros del día)
  const dailyRows = useMemo(() => {
    const byUser = {};
    asistenciasDia.forEach((a) => {
      const uid = String(a.usuario_id || a.empleado_id);
      if (!byUser[uid]) byUser[uid] = { entrada: null, salida: null };
      if (a.tipo === 'salida') byUser[uid].salida = a;
      else byUser[uid].entrada = a;
    });

    // Incluir todo el personal activo (trabajadores, admins y superadmins)
    const rows = personal.map((p) => {
      const reg = byUser[String(p.id)] || { entrada: null, salida: null };
      const workedMins = calcWorkedMinutes(reg.entrada, reg.salida);
      let estado = 'ausente';
      if (reg.entrada && reg.salida) estado = 'completo';
      else if (reg.entrada) estado = 'en_turno';
      else if (reg.salida) estado = 'solo_salida';
      return {
        persona: p,
        entrada: reg.entrada,
        salida: reg.salida,
        workedMins,
        estado,
      };
    });

    // Si existiera algún registro en BD de un usuario que ya no está en personal activo, incluirlo también
    Object.entries(byUser).forEach(([uid, reg]) => {
      if (!personalMap[uid]) {
        const ref = reg.entrada || reg.salida;
        const workedMins = calcWorkedMinutes(reg.entrada, reg.salida);
        let estado = 'ausente';
        if (reg.entrada && reg.salida) estado = 'completo';
        else if (reg.entrada) estado = 'en_turno';
        else if (reg.salida) estado = 'solo_salida';
        rows.push({
          persona: {
            id: uid,
            nombre: ref?.usuario_nombre || `Usuario #${uid}`,
            correo: '',
            nivel: 1,
            rol: 'Trabajador',
            foto_url: '',
          },
          entrada: reg.entrada,
          salida: reg.salida,
          workedMins,
          estado,
        });
      }
    });

    return rows;
  }, [personal, personalMap, asistenciasDia]);

  // KPIs diarios
  const dailyStats = useMemo(() => {
    const total = dailyRows.length;
    const presentes = dailyRows.filter((r) => r.entrada || r.salida).length;
    const completos = dailyRows.filter((r) => r.estado === 'completo').length;
    const ausentes = dailyRows.filter((r) => r.estado === 'ausente').length;
    return { total, presentes, completos, ausentes };
  }, [dailyRows]);

  // Filas diarias filtradas
  const filteredDailyRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dailyRows.filter((row) => {
      if (rolFilter !== 'todos' && String(row.persona.nivel) !== rolFilter) return false;
      if (estadoFilter !== 'todos') {
        if (estadoFilter === 'presentes' && !row.entrada && !row.salida) return false;
        if (estadoFilter === 'en_turno' && row.estado !== 'en_turno' && row.estado !== 'solo_salida') return false;
        if (estadoFilter !== 'presentes' && estadoFilter !== 'en_turno' && row.estado !== estadoFilter) return false;
      }
      if (!q) return true;
      return (
        (row.persona.nombre || '').toLowerCase().includes(q) ||
        (row.persona.correo || '').toLowerCase().includes(q) ||
        (row.persona.rol || '').toLowerCase().includes(q)
      );
    });
  }, [dailyRows, search, rolFilter, estadoFilter]);

  // Filas agrupadas del Historial (por fecha + usuario)
  const historyRows = useMemo(() => {
    const groups = new Map();
    asistenciasHist.forEach((a) => {
      const uid = String(a.usuario_id || a.empleado_id);
      const key = `${a.fecha}__${uid}`;
      if (!groups.has(key)) {
        const persona = personalMap[uid] || {
          id: uid,
          nombre: a.usuario_nombre || `Usuario #${uid}`,
          correo: '',
          nivel: 1,
          rol: 'Trabajador',
          foto_url: '',
        };
        groups.set(key, { key, fecha: a.fecha, persona, entrada: null, salida: null });
      }
      const g = groups.get(key);
      if (a.tipo === 'salida') g.salida = a;
      else g.entrada = a;
    });

    const list = Array.from(groups.values()).map((g) => {
      const workedMins = calcWorkedMinutes(g.entrada, g.salida);
      let estado = 'ausente';
      if (g.entrada && g.salida) estado = 'completo';
      else if (g.entrada) estado = 'en_turno';
      else if (g.salida) estado = 'solo_salida';
      return { ...g, workedMins, estado };
    });

    // Ordenar más reciente primero y luego por nombre
    list.sort((a, b) => {
      if (a.fecha !== b.fecha) return b.fecha.localeCompare(a.fecha);
      return (a.persona.nombre || '').localeCompare(b.persona.nombre || '');
    });

    // Filtro por rol y búsqueda también aplicable si personaHistId === 'todos'
    const q = search.trim().toLowerCase();
    return list.filter((row) => {
      if (personaHistId === 'todos' && rolFilter !== 'todos' && String(row.persona.nivel) !== rolFilter) {
        return false;
      }
      if (q) {
        const match = (row.persona.nombre || '').toLowerCase().includes(q) ||
          (row.persona.correo || '').toLowerCase().includes(q) ||
          (row.fecha || '').includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [asistenciasHist, personalMap, personaHistId, rolFilter, search]);

  // Resumen KPI del Historial
  const historyStats = useMemo(() => {
    const diasConRegistro = historyRows.length;
    const completos = historyRows.filter((r) => r.estado === 'completo').length;
    const totalMins = historyRows.reduce((acc, r) => acc + (r.workedMins || 0), 0);
    const personasUnicas = new Set(historyRows.map((r) => r.persona.id)).size;
    return { diasConRegistro, completos, totalMins, personasUnicas };
  }, [historyRows]);

  // Exportar CSV (UTF-8 con BOM para Excel)
  const handleExportCSV = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    let headers = [];
    let rows = [];
    let filename = '';

    if (subTab === 'diaria') {
      headers = ['Fecha', 'Nombre', 'Correo', 'Rol', 'Entrada', 'Salida', 'Horas Trabajadas', 'Estado'];
      rows = filteredDailyRows.map((r) => [
        fechaDia,
        r.persona.nombre,
        r.persona.correo,
        r.persona.rol,
        r.entrada ? formatHora12(r.entrada.hora) : 'Sin registro',
        r.salida ? formatHora12(r.salida.hora) : 'Sin registro',
        formatDuration(r.workedMins),
        r.estado === 'completo' ? 'Completo' : r.estado === 'en_turno' ? 'En turno' : r.estado === 'solo_salida' ? 'Solo salida' : 'Ausente',
      ]);
      filename = `asistencias_${fechaDia}.csv`;
    } else {
      headers = ['Fecha', 'Nombre', 'Correo', 'Rol', 'Entrada', 'Salida', 'Horas Trabajadas', 'Estado'];
      rows = historyRows.map((r) => [
        r.fecha,
        r.persona.nombre,
        r.persona.correo,
        r.persona.rol,
        r.entrada ? formatHora12(r.entrada.hora) : 'Sin registro',
        r.salida ? formatHora12(r.salida.hora) : 'Sin registro',
        formatDuration(r.workedMins),
        r.estado === 'completo' ? 'Completo' : r.estado === 'en_turno' ? 'En turno' : 'Solo salida',
      ]);
      filename = `historial_asistencias_${fechaInicio}_a_${fechaFin}.csv`;
    }

    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((row) => row.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const renderEstadoBadge = (estado) => {
    if (estado === 'completo') {
      return (
        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 whitespace-nowrap">
          <CheckCircle2 size={11} /> Completo
        </span>
      );
    }
    if (estado === 'en_turno') {
      return (
        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 whitespace-nowrap">
          <Clock size={11} /> En turno
        </span>
      );
    }
    if (estado === 'solo_salida') {
      return (
        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap">
          <AlertCircle size={11} /> Solo salida
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 whitespace-nowrap">
        Sin registro
      </span>
    );
  };

  const toggleEstadoFilter = (val) => {
    setEstadoFilter((prev) => (prev === val ? 'todos' : val));
  };

  return (
    <div className="space-y-4">
      {/* Modales exclusivos de Super Administrador */}
      {isSuperAdmin && registerModal && (
        <RegistrarAsistenciaModal
          personal={personal}
          defaultValues={registerModal}
          onClose={() => setRegisterModal(null)}
          onSaved={() => {
            showToast('Asistencia registrada correctamente.');
            reloadCurrent();
          }}
        />
      )}
      {isSuperAdmin && editModal && (
        <EditarAsistenciaModal
          registro={editModal}
          onClose={() => setEditModal(null)}
          onSaved={() => {
            showToast('Registro de asistencia actualizado.');
            reloadCurrent();
          }}
        />
      )}

      {/* Encabezado limpio en una sola fila */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Asistencias
            </h1>
            {isSuperAdmin ? (
              <span
                title="Puedes agregar, editar y eliminar registros"
                className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200/80 whitespace-nowrap"
              >
                <ShieldCheck size={11} /> Editor
              </span>
            ) : (
              <span
                title="Solo un Superadmin puede editar registros"
                className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200/80 whitespace-nowrap"
              >
                <Lock size={11} /> Lectura
              </span>
            )}
          </div>
          <p className="text-slate-500 text-xs sm:text-sm mt-0.5">
            Entradas y salidas del equipo
          </p>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={reloadCurrent}
            disabled={loading}
            title="Actualizar lista"
            aria-label="Actualizar"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 shadow-sm transition-all disabled:opacity-50"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>

          <button
            onClick={handleExportCSV}
            title="Descargar en Excel (CSV)"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-sm transition-all whitespace-nowrap"
          >
            <Download size={14} className="text-emerald-600" />
            <span>Exportar</span>
          </button>

          {isSuperAdmin && (
            <button
              onClick={() => setRegisterModal({ fecha: subTab === 'diaria' ? fechaDia : hoy, tipo: 'entrada' })}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap"
            >
              <Plus size={15} />
              <span>Registrar</span>
            </button>
          )}
        </div>
      </div>

      {/* Notificaciones */}
      {toastMsg && (
        <div className="flex items-center gap-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold px-4 py-2.5 rounded-xl">
          <Check size={15} className="flex-shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="flex items-center gap-2.5 bg-red-50 border border-red-200 text-red-700 text-xs font-bold px-4 py-2.5 rounded-xl">
          <AlertCircle size={15} className="flex-shrink-0" />
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="ml-auto p-1 hover:bg-red-100 rounded">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Selector de vista compacto tipo píldora */}
      <div className="inline-flex bg-slate-100/90 border border-slate-200/70 rounded-xl p-1 gap-1">
        <button
          onClick={() => setSubTab('diaria')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 whitespace-nowrap ${
            subTab === 'diaria'
              ? 'bg-white text-emerald-700 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <CalendarCheck size={14} />
          Por día
        </button>
        <button
          onClick={() => setSubTab('historial')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 whitespace-nowrap ${
            subTab === 'historial'
              ? 'bg-white text-emerald-700 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <History size={14} />
          Historial
        </button>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* VISTA 1: PASE DE LISTA DIARIO                                      */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {subTab === 'diaria' && (
        <div className="space-y-3.5">
          {/* Resumen interactivo: un clic filtra la lista */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setEstadoFilter('todos')}
              className={`bg-white rounded-2xl p-3 border text-left transition-all flex items-center gap-3 hover:shadow-sm ${
                estadoFilter === 'todos'
                  ? 'border-slate-300 ring-2 ring-slate-200/80 shadow-sm'
                  : 'border-slate-100 hover:border-slate-200'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center flex-shrink-0">
                <Users size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-black text-slate-900 leading-none tabular-nums">{dailyStats.total}</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-1 truncate">Todos</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => toggleEstadoFilter('presentes')}
              className={`bg-white rounded-2xl p-3 border text-left transition-all flex items-center gap-3 hover:shadow-sm ${
                estadoFilter === 'presentes'
                  ? 'border-emerald-300 ring-2 ring-emerald-200/70 shadow-sm'
                  : 'border-slate-100 hover:border-emerald-200'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
                <LogIn size={18} />
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-1.5">
                  <p className="text-2xl font-black text-emerald-700 leading-none tabular-nums">{dailyStats.presentes}</p>
                  {dailyStats.total > 0 && (
                    <span className="text-[10px] font-bold text-emerald-600/80 tabular-nums">
                      {Math.round((dailyStats.presentes / dailyStats.total) * 100)}%
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-slate-500 mt-1 truncate">Presentes</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => toggleEstadoFilter('completo')}
              className={`bg-white rounded-2xl p-3 border text-left transition-all flex items-center gap-3 hover:shadow-sm ${
                estadoFilter === 'completo'
                  ? 'border-blue-300 ring-2 ring-blue-200/70 shadow-sm'
                  : 'border-slate-100 hover:border-blue-200'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
                <CheckCircle2 size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-black text-blue-700 leading-none tabular-nums">{dailyStats.completos}</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-1 truncate">Completos</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => toggleEstadoFilter('ausente')}
              className={`bg-white rounded-2xl p-3 border text-left transition-all flex items-center gap-3 hover:shadow-sm ${
                estadoFilter === 'ausente'
                  ? 'border-rose-300 ring-2 ring-rose-200/70 shadow-sm'
                  : 'border-slate-100 hover:border-rose-200'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center flex-shrink-0">
                <AlertCircle size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-black text-rose-600 leading-none tabular-nums">{dailyStats.ausentes}</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-1 truncate">Sin registro</p>
              </div>
            </button>
          </div>

          {/* Barra simple: Fecha + Buscador + Rol */}
          <div className="bg-white rounded-2xl p-2.5 sm:p-3 border border-slate-100 shadow-sm flex flex-wrap items-center gap-2">
            {/* Selector de fecha con flechas */}
            <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200/90 rounded-xl p-0.5 flex-shrink-0">
              <button
                onClick={() => setFechaDia((f) => addDays(f, -1))}
                title="Día anterior"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-slate-800 transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              <input
                type="date"
                value={fechaDia}
                onChange={(e) => setFechaDia(e.target.value || hoy)}
                className="bg-transparent text-xs font-extrabold text-slate-800 px-1 py-1 focus:outline-none"
              />
              <button
                onClick={() => setFechaDia((f) => addDays(f, 1))}
                title="Día siguiente"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-slate-800 transition-colors"
              >
                <ChevronRight size={14} />
              </button>
              {fechaDia !== hoy && (
                <button
                  onClick={() => setFechaDia(hoy)}
                  className="ml-0.5 mr-0.5 px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10.5px] font-bold hover:bg-emerald-700 transition-colors"
                >
                  Hoy
                </button>
              )}
            </div>

            {/* Buscador amplio */}
            <div className="relative flex-1 min-w-[170px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar persona..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200/90 bg-slate-50 text-xs sm:text-sm font-medium text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                  aria-label="Limpiar búsqueda"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Filtro de Rol compacto */}
            <select
              value={rolFilter}
              onChange={(e) => setRolFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200/90 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none focus:border-emerald-400 cursor-pointer"
            >
              <option value="todos">Todos los roles</option>
              <option value="1">Trabajadores</option>
              <option value="2">Admins</option>
              <option value="3">Super Admins</option>
            </select>
          </div>

          {/* Tabla Diaria */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Calendar size={15} className="text-emerald-600" />
                <h2 className="font-extrabold text-slate-800 text-sm capitalize">
                  {formatFechaLarga(fechaDia)}
                </h2>
              </div>
              <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
                {filteredDailyRows.length} persona{filteredDailyRows.length !== 1 ? 's' : ''}
              </span>
            </div>

            {loading ? (
              <div className="py-16 text-center text-slate-400 text-sm">
                <div className="w-8 h-8 border-2 border-slate-200 border-t-emerald-500 rounded-full animate-spin mx-auto mb-3" />
                Cargando asistencias...
              </div>
            ) : filteredDailyRows.length === 0 ? (
              <div className="py-14 text-center text-slate-400 text-sm">
                No se encontró personal con los filtros seleccionados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="px-3 sm:px-4 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Personal</th>
                      <th className="hidden xl:table-cell px-2.5 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Rol</th>
                      <th className="px-2 sm:px-3 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Entrada</th>
                      <th className="px-2 sm:px-3 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Salida</th>
                      <th className="hidden lg:table-cell px-2.5 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Horas</th>
                      <th className="hidden xl:table-cell px-2.5 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Estado</th>
                      <th className="px-3 sm:px-4 py-2.5 text-right text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Hist.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {filteredDailyRows.map(({ persona, entrada, salida, workedMins, estado }) => {
                      const rb = getRolBadge(persona.nivel);
                      return (
                        <tr key={persona.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-3 sm:px-4 py-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden flex-shrink-0 border border-slate-200">
                                {persona.foto_url ? (
                                  <img
                                    src={persona.foto_url}
                                    alt={persona.nombre}
                                    className="w-full h-full object-cover"
                                    onError={(e) => { e.target.style.display = 'none'; }}
                                  />
                                ) : (
                                  <span className="font-black text-xs text-slate-500">
                                    {persona.nombre?.charAt(0)?.toUpperCase() || '?'}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-[13px] text-slate-800 leading-tight truncate max-w-[160px] sm:max-w-[200px]" title={persona.nombre}>
                                  {persona.nombre}
                                </p>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                  <span className={`xl:hidden inline-block text-[9.5px] font-bold px-1.5 py-0.5 rounded-full border leading-none ${rb.cls}`}>
                                    {rb.label}
                                  </span>
                                  <span className="xl:hidden">
                                    {renderEstadoBadge(estado)}
                                  </span>
                                  {persona.correo && (
                                    <p className="hidden xl:block text-[10.5px] text-slate-400 truncate max-w-[180px]" title={persona.correo}>
                                      {persona.correo}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="hidden xl:table-cell px-2.5 py-2.5 whitespace-nowrap">
                            <span className={`inline-block text-[10.5px] font-bold px-2 py-0.5 rounded-full border ${rb.cls}`}>
                              {rb.label}
                            </span>
                          </td>
                          <td className="px-2 sm:px-3 py-2.5">
                            <PaseCell
                              registro={entrada}
                              tipo="entrada"
                              isSuperAdmin={isSuperAdmin}
                              onQuickAdd={() => setRegisterModal({ usuario_id: persona.id, fecha: fechaDia, tipo: 'entrada' })}
                              onEdit={(reg) => setEditModal(reg)}
                              onDelete={handleDelete}
                              confirmDelId={confirmDelId}
                              setConfirmDelId={setConfirmDelId}
                              deletingId={deletingId}
                            />
                          </td>
                          <td className="px-2 sm:px-3 py-2.5">
                            <PaseCell
                              registro={salida}
                              tipo="salida"
                              isSuperAdmin={isSuperAdmin}
                              onQuickAdd={() => setRegisterModal({ usuario_id: persona.id, fecha: fechaDia, tipo: 'salida' })}
                              onEdit={(reg) => setEditModal(reg)}
                              onDelete={handleDelete}
                              confirmDelId={confirmDelId}
                              setConfirmDelId={setConfirmDelId}
                              deletingId={deletingId}
                            />
                          </td>
                          <td className="hidden lg:table-cell px-2.5 py-2.5 text-xs font-extrabold text-slate-700 font-mono whitespace-nowrap">
                            {formatDuration(workedMins)}
                          </td>
                          <td className="hidden xl:table-cell px-2.5 py-2.5 whitespace-nowrap">
                            {renderEstadoBadge(estado)}
                          </td>
                          <td className="px-3 sm:px-4 py-2.5 text-right whitespace-nowrap">
                            <button
                              onClick={() => {
                                setPersonaHistId(String(persona.id));
                                setSubTab('historial');
                              }}
                              title="Ver historial completo"
                              className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 px-2.5 py-1.5 rounded-lg transition-colors"
                            >
                              <History size={13} />
                              <span className="hidden lg:inline">Ver</span>
                            </button>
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
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* VISTA 2: HISTORIAL POR PERSONA Y RANGO DE FECHAS                   */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {subTab === 'historial' && (
        <div className="space-y-5">
          {/* Controles del historial */}
          <div className="bg-white rounded-2xl p-3 sm:p-3.5 border border-slate-100 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
            {/* Persona */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Persona
              </label>
              <select
                value={personaHistId}
                onChange={(e) => setPersonaHistId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200/90 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-emerald-400"
              >
                <option value="todos">Todo el equipo</option>
                {personal.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>

            {/* Desde */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Desde
              </label>
              <input
                type="date"
                value={fechaInicio}
                onChange={(e) => setFechaInicio(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200/90 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-emerald-400"
              />
            </div>

            {/* Hasta */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Hasta
              </label>
              <input
                type="date"
                value={fechaFin}
                onChange={(e) => setFechaFin(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200/90 bg-slate-50 text-xs font-bold text-slate-700 focus:outline-none focus:bg-white focus:border-emerald-400"
              />
            </div>

            {/* Atajos rápidos */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Rápido
              </label>
              <div className="flex gap-1.5">
                <button
                  onClick={() => { setFechaInicio(addDays(hoy, -6)); setFechaFin(hoy); }}
                  className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
                >
                  7d
                </button>
                <button
                  onClick={() => { setFechaInicio(addDays(hoy, -14)); setFechaFin(hoy); }}
                  className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
                >
                  15d
                </button>
                <button
                  onClick={() => {
                    const d = new Date();
                    const first = toLocalISODate(new Date(d.getFullYear(), d.getMonth(), 1));
                    setFechaInicio(first);
                    setFechaFin(hoy);
                  }}
                  className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
                >
                  Mes
                </button>
              </div>
            </div>
          </div>

          {/* KPIs compactos del Historial */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center flex-shrink-0">
                <Calendar size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-black text-slate-900 leading-none tabular-nums">{historyStats.diasConRegistro}</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-1 truncate">Días</p>
              </div>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center flex-shrink-0">
                <CheckCircle2 size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-black text-emerald-700 leading-none tabular-nums">{historyStats.completos}</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-1 truncate">Completos</p>
              </div>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
                <Clock size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-black text-blue-700 leading-none tabular-nums">{formatDuration(historyStats.totalMins)}</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-1 truncate">Horas</p>
              </div>
            </div>
            <div className="bg-white rounded-2xl p-3 border border-slate-100 shadow-sm flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center flex-shrink-0">
                <Users size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-2xl font-black text-slate-900 leading-none tabular-nums">{historyStats.personasUnicas}</p>
                <p className="text-[11px] font-semibold text-slate-500 mt-1 truncate">Personas</p>
              </div>
            </div>
          </div>

          {/* Tabla de Historial */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <User size={16} className="text-emerald-600" />
                <h2 className="font-extrabold text-slate-800 text-sm">
                  {personaHistId === 'todos'
                    ? 'Historial General de Asistencias'
                    : `Historial de ${personalMap[personaHistId]?.nombre || 'Usuario'}`}
                </h2>
              </div>
              {isSuperAdmin && personaHistId !== 'todos' && (
                <button
                  onClick={() => setRegisterModal({ usuario_id: personaHistId, fecha: hoy, tipo: 'entrada' })}
                  className="inline-flex items-center gap-1 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-lg transition-colors"
                >
                  <Plus size={13} /> Poner asistencia a esta persona
                </button>
              )}
            </div>

            {loading ? (
              <div className="py-16 text-center text-slate-400 text-sm">
                <div className="w-8 h-8 border-2 border-slate-200 border-t-emerald-500 rounded-full animate-spin mx-auto mb-3" />
                Cargando historial...
              </div>
            ) : historyRows.length === 0 ? (
              <div className="py-14 text-center">
                <p className="text-slate-700 font-bold mb-1">Sin registros en este periodo</p>
                <p className="text-slate-400 text-sm">
                  No hay asistencias registradas entre {fechaInicio} y {fechaFin}.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="px-3 sm:px-4 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Fecha</th>
                      <th className="px-2 sm:px-3 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider">Personal</th>
                      <th className="hidden xl:table-cell px-2.5 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Rol</th>
                      <th className="px-2 sm:px-3 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Entrada</th>
                      <th className="px-2 sm:px-3 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Salida</th>
                      <th className="hidden lg:table-cell px-2.5 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Horas</th>
                      <th className="hidden xl:table-cell px-2.5 py-2.5 text-left text-[10.5px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {historyRows.map((row) => {
                      const rb = getRolBadge(row.persona.nivel);
                      return (
                        <tr key={row.key} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-3 sm:px-4 py-2.5 text-xs font-bold text-slate-700 whitespace-nowrap capitalize">
                            {formatFechaLarga(row.fecha)}
                          </td>
                          <td className="px-2 sm:px-3 py-2.5">
                            <p className="font-bold text-[13px] text-slate-800 leading-tight truncate max-w-[160px] sm:max-w-[200px]" title={row.persona.nombre}>
                              {row.persona.nombre}
                            </p>
                            <div className="xl:hidden flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className={`inline-block text-[9.5px] font-bold px-1.5 py-0.5 rounded-full border leading-none ${rb.cls}`}>
                                {rb.label}
                              </span>
                              {renderEstadoBadge(row.estado)}
                            </div>
                          </td>
                          <td className="hidden xl:table-cell px-2.5 py-2.5 whitespace-nowrap">
                            <span className={`inline-block text-[10.5px] font-bold px-2 py-0.5 rounded-full border ${rb.cls}`}>
                              {rb.label}
                            </span>
                          </td>
                          <td className="px-2 sm:px-3 py-2.5">
                            <PaseCell
                              registro={row.entrada}
                              tipo="entrada"
                              isSuperAdmin={isSuperAdmin}
                              onQuickAdd={() => setRegisterModal({ usuario_id: row.persona.id, fecha: row.fecha, tipo: 'entrada' })}
                              onEdit={(reg) => setEditModal(reg)}
                              onDelete={handleDelete}
                              confirmDelId={confirmDelId}
                              setConfirmDelId={setConfirmDelId}
                              deletingId={deletingId}
                            />
                          </td>
                          <td className="px-2 sm:px-3 py-2.5">
                            <PaseCell
                              registro={row.salida}
                              tipo="salida"
                              isSuperAdmin={isSuperAdmin}
                              onQuickAdd={() => setRegisterModal({ usuario_id: row.persona.id, fecha: row.fecha, tipo: 'salida' })}
                              onEdit={(reg) => setEditModal(reg)}
                              onDelete={handleDelete}
                              confirmDelId={confirmDelId}
                              setConfirmDelId={setConfirmDelId}
                              deletingId={deletingId}
                            />
                          </td>
                          <td className="hidden lg:table-cell px-2.5 py-2.5 text-xs font-extrabold text-slate-700 font-mono whitespace-nowrap">
                            {formatDuration(row.workedMins)}
                          </td>
                          <td className="hidden xl:table-cell px-2.5 py-2.5 whitespace-nowrap">
                            {renderEstadoBadge(row.estado)}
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
      )}
    </div>
  );
};

export default AsistenciasSection;
