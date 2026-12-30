-- ============================================================
-- SCRIPT COMPLETO DE INVENTARIO Y TRAZABILIDAD - SUPABASE
-- ECG CORPORATIVO
-- ============================================================

-- 1. Tabla de Categorías de Inventario
CREATE TABLE IF NOT EXISTS categorias_inventario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(100) UNIQUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Categorías por defecto
INSERT INTO categorias_inventario (nombre) VALUES
('Equipos de Medición'),
('Termografía'),
('Calidad de Energía'),
('Herramientas de Mano'),
('Seguridad y EPP'),
('Transformadores y Pruebas'),
('Consumibles / Material')
ON CONFLICT (nombre) DO NOTHING;

-- 2. Tabla de Ubicaciones
CREATE TABLE IF NOT EXISTS ubicaciones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(150) NOT NULL,
    tipo VARCHAR(50) DEFAULT 'SITIO', -- 'ALMACEN', 'SITIO', 'TALLER', 'CLIENTE'
    direccion TEXT,
    responsable VARCHAR(150),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Ubicaciones por defecto
INSERT INTO ubicaciones (nombre, tipo, direccion, responsable) VALUES
('Almacén Central ECG', 'ALMACEN', 'Oficina Central ECG, Edificio B', 'Almacén Central'),
('Subestación Eléctrica Monterrey', 'SITIO', 'Parque Industrial Apodaca, NL', 'Ing. Carlos Mendoza'),
('Planta Solar Juárez', 'SITIO', 'Km 32 Carretera Cd. Juárez', 'Téc. Roberto Gómez'),
('Taller de Mantenimiento y Calibración', 'TALLER', 'Laboratorio de Pruebas ECG', 'Ing. Laura Ríos')
ON CONFLICT DO NOTHING;

-- 3. Tabla de Artículos / Equipos
CREATE TABLE IF NOT EXISTS articulos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo VARCHAR(50) UNIQUE NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    categoria VARCHAR(100) DEFAULT 'Equipos de Medición',
    descripcion TEXT,
    num_serie VARCHAR(100),
    estado VARCHAR(50) DEFAULT 'DISPONIBLE' CHECK (estado IN ('DISPONIBLE', 'EN_USO', 'BAJA')),
    ultima_ubicacion_id UUID REFERENCES ubicaciones(id) ON DELETE SET NULL,
    ultimo_uso_fecha TIMESTAMP WITH TIME ZONE,
    ultimo_responsable VARCHAR(150),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Tabla de Historial de Movimientos (Entradas y Salidas - Trazabilidad)
CREATE TABLE IF NOT EXISTS movimientos_inventario (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    articulo_id UUID REFERENCES articulos(id) ON DELETE CASCADE,
    tipo_movimiento VARCHAR(20) NOT NULL CHECK (tipo_movimiento IN ('ENTRADA', 'SALIDA')),
    origen_id UUID REFERENCES ubicaciones(id) ON DELETE SET NULL,
    destino_id UUID REFERENCES ubicaciones(id) ON DELETE SET NULL,
    responsable VARCHAR(150) NOT NULL, -- ¿Quién lo usó?
    fecha_movimiento TIMESTAMP WITH TIME ZONE DEFAULT NOW(), -- ¿Cuándo se usó?
    observaciones TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Trigger para actualizar automáticamente "Último Lugar de Uso", "Responsable" y "Estado"
CREATE OR REPLACE FUNCTION actualizar_ultimo_uso_articulo()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.tipo_movimiento = 'SALIDA' THEN
        UPDATE articulos
        SET 
            estado = 'EN_USO',
            ultima_ubicacion_id = NEW.destino_id,
            ultimo_uso_fecha = NEW.fecha_movimiento,
            ultimo_responsable = NEW.responsable
        WHERE id = NEW.articulo_id;
    ELSIF NEW.tipo_movimiento = 'ENTRADA' THEN
        UPDATE articulos
        SET 
            estado = 'DISPONIBLE',
            ultima_ubicacion_id = NEW.destino_id,
            ultimo_uso_fecha = NEW.fecha_movimiento,
            ultimo_responsable = NEW.responsable
        WHERE id = NEW.articulo_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_actualizar_ultimo_uso ON movimientos_inventario;

CREATE TRIGGER trg_actualizar_ultimo_uso
AFTER INSERT ON movimientos_inventario
FOR EACH ROW EXECUTE FUNCTION actualizar_ultimo_uso_articulo();

-- 6. Habilitar RLS (Row Level Security) en Supabase
ALTER TABLE categorias_inventario ENABLE ROW LEVEL SECURITY;
ALTER TABLE ubicaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE articulos ENABLE ROW LEVEL SECURITY;
ALTER TABLE movimientos_inventario ENABLE ROW LEVEL SECURITY;

-- Políticas de lectura y escritura públicas/autenticadas
DROP POLICY IF EXISTS "Permitir todo en categorias" ON categorias_inventario;
CREATE POLICY "Permitir todo en categorias" ON categorias_inventario FOR ALL USING (true);

DROP POLICY IF EXISTS "Permitir lectura completa de ubicaciones" ON ubicaciones;
CREATE POLICY "Permitir lectura completa de ubicaciones" ON ubicaciones FOR SELECT USING (true);

DROP POLICY IF EXISTS "Permitir escritura en ubicaciones" ON ubicaciones;
CREATE POLICY "Permitir escritura en ubicaciones" ON ubicaciones FOR ALL USING (true);

DROP POLICY IF EXISTS "Permitir lectura completa de articulos" ON articulos;
CREATE POLICY "Permitir lectura completa de articulos" ON articulos FOR SELECT USING (true);

DROP POLICY IF EXISTS "Permitir escritura en articulos" ON articulos;
CREATE POLICY "Permitir escritura en articulos" ON articulos FOR ALL USING (true);

DROP POLICY IF EXISTS "Permitir lectura de movimientos" ON movimientos_inventario;
CREATE POLICY "Permitir lectura de movimientos" ON movimientos_inventario FOR SELECT USING (true);

DROP POLICY IF EXISTS "Permitir insercion de movimientos" ON movimientos_inventario;
CREATE POLICY "Permitir insercion de movimientos" ON movimientos_inventario FOR INSERT WITH CHECK (true);
