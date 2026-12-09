-- ─────────────────────────────────────────────────────────────────────────────
-- ECG CORPORATIVO: HABILITAR EDICIÓN DE CATEGORÍAS Y CÓDIGOS EN TODOS LOS ARTÍCULOS
-- Ejecutar en: Supabase Dashboard → SQL Editor → New query → Run
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Agregar columna categoria a articulos_catalogo si no existe
ALTER TABLE articulos_catalogo
  ADD COLUMN IF NOT EXISTS categoria TEXT DEFAULT 'Otros';

-- 2. Actualizar la vista unificada para leer categoria y codigo de articulos_catalogo
--    e incluir interruptores y accesorios_varios
CREATE OR REPLACE VIEW vista_articulos_completo AS
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Tubos') AS categoria, medidas_en_pulgadas AS medidas, 'tubos' AS tabla_origen FROM tubos
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Conectores') AS categoria, medidas_en_pulgadas AS medidas, 'conectores' AS tabla_origen FROM conectores
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Coples') AS categoria, medidas_en_pulgadas AS medidas, 'coples' AS tabla_origen FROM coples
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Abrazaderas') AS categoria, medidas_en_pulgadas AS medidas, 'abrazaderas' AS tabla_origen FROM abrazaderas
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Cables') AS categoria, NULL AS medidas, 'cables' AS tabla_origen FROM cables
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Iluminación') AS categoria, NULL AS medidas, 'iluminacion' AS tabla_origen FROM iluminacion
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Cajas y Registros') AS categoria, NULL AS medidas, 'cajas_registros' AS tabla_origen FROM cajas_registros
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Fontanería') AS categoria, NULL AS medidas, 'fontaneria_y_valvulas' AS tabla_origen FROM fontaneria_y_valvulas
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Cajas y Tableros') AS categoria, NULL AS medidas, 'cajas_y_tableros' AS tabla_origen FROM cajas_y_tableros
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Sistemas Tierra') AS categoria, NULL AS medidas, 'sistemas_tierra_y_protecciones' AS tabla_origen FROM sistemas_tierra_y_protecciones
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Herramientas y Estructuras') AS categoria, NULL AS medidas, 'herramientas_y_estructuras' AS tabla_origen FROM herramientas_y_estructuras
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Interruptores') AS categoria, NULL AS medidas, 'interruptores' AS tabla_origen FROM interruptores
  UNION ALL
  SELECT id, codigo, descripcion AS nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Accesorios Varios') AS categoria, NULL AS medidas, 'accesorios_varios' AS tabla_origen FROM accesorios_varios
  UNION ALL
  SELECT id, codigo, nombre, unidad, precio, COALESCE(NULLIF(TRIM(categoria), ''), 'Otros') AS categoria, NULL AS medidas, 'articulos_catalogo' AS tabla_origen FROM articulos_catalogo;

-- 3. Recargar caché de esquema de PostgREST inmediatamente
NOTIFY pgrst, 'reload schema';
