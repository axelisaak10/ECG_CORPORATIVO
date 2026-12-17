CARPETA DE FORMATOS OFICIALES (WORD Y EXCEL) - ECG CORPORATIVO
==============================================================

Coloca aquí tus archivos .docx, .doc, .xlsx y .xls para alojarlos
GRATIS en Vercel sin ocupar espacio de la base de datos (Supabase).

PASOS PARA AGREGAR UN FORMATO:
1. Copia tu archivo Word o Excel dentro de esta carpeta:
   public/assets/formatos/
   (Recomendación: usa nombres sin acentos ni espacios, por ejemplo:
    FOR-ADM-01_solicitud_vacaciones.docx
    FOR-ING-02_checklist_subestacion.xlsx)

2. Regístralo en el archivo:
   src/data/formatos.js
   con la ruta:
   url: '/assets/formatos/TU_ARCHIVO.docx'

3. Sube los cambios a GitHub (git add, git commit, git push).
   Vercel publicará automáticamente los archivos en pocos segundos.

NOTA: Si prefieres no subir archivos a GitHub, también puedes subirlos
a Google Drive o OneDrive (gratis) y pegar el enlace en src/data/formatos.js.
