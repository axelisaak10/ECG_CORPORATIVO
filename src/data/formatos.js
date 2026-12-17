// ─────────────────────────────────────────────────────────────────────────────
// CATÁLOGO DE FORMATOS OFICIALES (WORD Y EXCEL) — ECG CORPORATIVO
// ─────────────────────────────────────────────────────────────────────────────
// Este catálogo NO usa base de datos y es 100% GRATIS.
//
// ¿CÓMO AGREGAR UN FORMATO? (Tienes 2 opciones gratuitas)
//
// ── OPCIÓN 1: Guardar el archivo en este mismo proyecto (Vercel CDN — GRATIS) ──
//   1. Copia tu archivo (.docx, .doc, .xlsx, .xls) en la carpeta:
//        public/assets/formatos/
//      Ejemplo: public/assets/formatos/FOR-ADM-01_solicitud_vacaciones.docx
//   2. Agrega un objeto en FORMATOS_DATA (abajo) con:
//        url: '/assets/formatos/FOR-ADM-01_solicitud_vacaciones.docx'
//   3. Sube los cambios a GitHub (git push) y Vercel lo publica automáticamente.
//
// ── OPCIÓN 2: Guardar en Google Drive o OneDrive (GRATIS, sin tocar código al actualizar el archivo) ──
//   1. Sube el Word o Excel a una carpeta de Google Drive o OneDrive.
//   2. Comparte el archivo con "Cualquier persona con el enlace (Lector)".
//   3. Pega el enlace tal cual en el campo `url`.
//      El panel convierte automáticamente enlaces de Google Drive y OneDrive
//      a descarga directa.
//
// CAMPOS DE CADA FORMATO:
//   id          : Identificador único (ej. 'for-adm-01')
//   codigo      : Código interno opcional (ej. 'FOR-ADM-01')
//   nombre      : Título visible del formato
//   descripcion : Breve explicación de para qué sirve
//   tipo        : 'word' | 'excel'
//   extension   : '.docx' | '.doc' | '.xlsx' | '.xls' | '.xlsm'
//   categoria   : Debe coincidir con alguna de FORMATO_CATEGORIAS
//   version     : Ej. 'v1.0' (opcional)
//   actualizado : Fecha de última actualización, ej. '2026-04-10' (opcional)
//   url         : Ruta local ('/assets/formatos/archivo.docx') o enlace externo (Drive/OneDrive)
//   nombreArchivo: Nombre sugerido al descargar (opcional, ej. 'FOR-ADM-01_Solicitud.docx')
// ─────────────────────────────────────────────────────────────────────────────

export const FORMATO_CATEGORIAS = [
  'General / Corporativo',
  'Ingeniería',
  'Dictaminación',
  'Capacitación',
  'Administración / RH',
  'Operaciones / Campo',
];

export const FORMATOS_DATA = [
  // ── EJEMPLOS (descomenta y reemplaza con tus formatos reales) ───────────────
  // {
  //   id: 'for-adm-01',
  //   codigo: 'FOR-ADM-01',
  //   nombre: 'Solicitud de Vacaciones y Permisos',
  //   descripcion: 'Formato oficial para solicitar días de vacaciones, permisos con o sin goce de sueldo.',
  //   tipo: 'word',
  //   extension: '.docx',
  //   categoria: 'Administración / RH',
  //   version: 'v1.0',
  //   actualizado: '2026-04-10',
  //   url: '/assets/formatos/FOR-ADM-01_solicitud_vacaciones.docx',
  //   nombreArchivo: 'FOR-ADM-01_Solicitud_Vacaciones.docx',
  // },
  // {
  //   id: 'for-ing-01',
  //   codigo: 'FOR-ING-01',
  //   nombre: 'Checklist de Mantenimiento a Subestación',
  //   descripcion: 'Hoja de cálculo con lista de verificación y mediciones preventivas en campo.',
  //   tipo: 'excel',
  //   extension: '.xlsx',
  //   categoria: 'Ingeniería',
  //   version: 'v2.1',
  //   actualizado: '2026-04-10',
  //   url: 'https://drive.google.com/file/d/PON_AQUI_EL_ID_DE_DRIVE/view?usp=sharing',
  //   nombreArchivo: 'FOR-ING-01_Checklist_Subestacion.xlsx',
  // },
];
