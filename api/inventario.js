const { createClient } = require('@supabase/supabase-js');
const { verifyToken }  = require('./_lib/jwt');
const { applyCors }    = require('./_lib/cors');

async function seedInitialInventarioData(supabase) {
  try {
    const initialCats = [
      'Equipos de Medición', 'Termografía', 'Calidad de Energía',
      'Herramientas de Mano', 'Seguridad y EPP', 'Transformadores y Pruebas', 'Consumibles / Material'
    ];
    for (const catName of initialCats) {
      await supabase.from('categorias_inventario').upsert({ nombre: catName }, { onConflict: 'nombre' });
    }

    const seedUbicaciones = [
      { nombre: 'Almacén Central ECG', tipo: 'ALMACEN', direccion: 'Oficina Central ECG, Edificio B', responsable: 'Almacén Central' },
      { nombre: 'Subestación Eléctrica Monterrey', tipo: 'SITIO', direccion: 'Parque Industrial Apodaca, NL', responsable: 'Ing. Carlos Mendoza' },
      { nombre: 'Planta Solar Juárez', tipo: 'SITIO', direccion: 'Km 32 Carretera Cd. Juárez', responsable: 'Téc. Roberto Gómez' },
      { nombre: 'Taller de Mantenimiento y Calibración', tipo: 'TALLER', direccion: 'Laboratorio de Pruebas ECG', responsable: 'Ing. Laura Ríos' }
    ];

    const { data: createdUbs } = await supabase.from('ubicaciones').insert(seedUbicaciones).select();
    if (!createdUbs || createdUbs.length === 0) return;

    const almacén = createdUbs.find(u => u.nombre.includes('Almacén')) || createdUbs[0];
    const mty = createdUbs.find(u => u.nombre.includes('Monterrey')) || createdUbs[0];
    const juarez = createdUbs.find(u => u.nombre.includes('Juárez')) || createdUbs[0];
    const taller = createdUbs.find(u => u.nombre.includes('Taller')) || createdUbs[0];

    const seedArticulos = [
      {
        codigo: 'EQ-TEL-01',
        nombre: 'Telurómetro Digital Fluke 1625-2',
        categoria: 'Equipos de Medición',
        descripcion: 'Medidor de resistencia de puesta a tierra y resistividad del terreno.',
        num_serie: 'FLK-994821',
        estado: 'EN_USO',
        ultima_ubicacion_id: mty.id,
        ultimo_uso_fecha: '2026-08-28T10:30:00.000Z',
        ultimo_responsable: 'Ing. Carlos Mendoza'
      },
      {
        codigo: 'EQ-MEG-02',
        nombre: 'Probador de Aislamiento Megger MIT515 5kV',
        categoria: 'Equipos de Medición',
        descripcion: 'Medidor de resistencia de aislamiento hasta 5 kV.',
        num_serie: 'MEG-553210',
        estado: 'DISPONIBLE',
        ultima_ubicacion_id: almacén.id,
        ultimo_uso_fecha: '2026-08-20T16:00:00.000Z',
        ultimo_responsable: 'Almacén Central'
      },
      {
        codigo: 'EQ-TER-03',
        nombre: 'Cámara Termográfica FLIR E8-XT',
        categoria: 'Termografía',
        descripcion: 'Cámara termográfica infrarroja con resolución MSX.',
        num_serie: 'FLIR-883912',
        estado: 'EN_USO',
        ultima_ubicacion_id: juarez.id,
        ultimo_uso_fecha: '2026-09-01T08:45:00.000Z',
        ultimo_responsable: 'Téc. Roberto Gómez'
      },
      {
        codigo: 'EQ-ANA-04',
        nombre: 'Analizador de Calidad de Energía Hioki PQ3100',
        categoria: 'Calidad de Energía',
        descripcion: 'Analizador trifásico de redes y transitorios.',
        num_serie: 'HIO-102938',
        estado: 'DISPONIBLE',
        ultima_ubicacion_id: taller.id,
        ultimo_uso_fecha: '2026-08-25T14:15:00.000Z',
        ultimo_responsable: 'Ing. Laura Ríos'
      },
      {
        codigo: 'HER-MAN-05',
        nombre: 'Maletín de Herramientas Dieléctricas 1000V',
        categoria: 'Herramientas de Mano',
        descripcion: 'Juego de pinzas y desarmadores aislados.',
        num_serie: 'N/A',
        estado: 'DISPONIBLE',
        ultima_ubicacion_id: almacén.id,
        ultimo_uso_fecha: '2026-08-15T09:00:00.000Z',
        ultimo_responsable: 'Almacén Central'
      }
    ];

    const { data: createdArts } = await supabase.from('articulos').insert(seedArticulos).select();
    if (!createdArts || createdArts.length === 0) return;

    const tel = createdArts.find(a => a.codigo === 'EQ-TEL-01');
    const ter = createdArts.find(a => a.codigo === 'EQ-TER-03');
    const meg = createdArts.find(a => a.codigo === 'EQ-MEG-02');

    const seedMovs = [];
    if (tel) {
      seedMovs.push({
        articulo_id: tel.id,
        tipo_movimiento: 'SALIDA',
        origen_id: almacén.id,
        destino_id: mty.id,
        responsable: 'Ing. Carlos Mendoza',
        fecha_movimiento: '2026-08-28T10:30:00.000Z',
        observaciones: 'Prueba de sistemas de puesta a tierra.'
      });
    }
    if (ter) {
      seedMovs.push({
        articulo_id: ter.id,
        tipo_movimiento: 'SALIDA',
        origen_id: almacén.id,
        destino_id: juarez.id,
        responsable: 'Téc. Roberto Gómez',
        fecha_movimiento: '2026-09-01T08:45:00.000Z',
        observaciones: 'Inspección termográfica de tableros solares.'
      });
    }
    if (meg) {
      seedMovs.push({
        articulo_id: meg.id,
        tipo_movimiento: 'ENTRADA',
        origen_id: mty.id,
        destino_id: almacén.id,
        responsable: 'Almacén Central',
        fecha_movimiento: '2026-08-20T16:00:00.000Z',
        observaciones: 'Retorno a almacén central.'
      });
    }
    if (seedMovs.length > 0) {
      await supabase.from('movimientos_inventario').insert(seedMovs);
    }
  } catch (err) {
    console.error('Error durante auto-seed de inventario:', err.message);
  }
}

module.exports = async function handler(req, res) {
  applyCors(req, res, 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) {
    return res.status(500).json({ error: 'Variables de entorno SUPABASE no configuradas.' });
  }

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

  // Verificar autenticación
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });

  const { sub: userId, nivel } = payload;
  const resource = req.query.r || 'all';
  const id       = req.query.id;

  // ── GET /api/inventario — Consulta de datos ──────────────────────────────
  if (req.method === 'GET') {
    if (nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

    try {
      if (resource === 'all') {
        let [resArt, resUb, resMov, resCat] = await Promise.all([
          supabase.from('articulos').select('*').order('created_at', { ascending: false }),
          supabase.from('ubicaciones').select('*').order('nombre', { ascending: true }),
          supabase.from('movimientos_inventario').select('*').order('fecha_movimiento', { ascending: false }),
          supabase.from('categorias_inventario').select('*').order('nombre', { ascending: true }),
        ]);

        const firstErr = resArt.error || resUb.error || resMov.error || resCat.error;
        if (firstErr) {
          return res.status(500).json({ error: firstErr.message || 'Error al consultar tablas de inventario en Supabase.' });
        }

        // Auto-seed si Supabase no tiene aún registros de inventario
        if ((!resUb.data || resUb.data.length === 0) && (!resArt.data || resArt.data.length === 0)) {
          await seedInitialInventarioData(supabase);
          [resArt, resUb, resMov, resCat] = await Promise.all([
            supabase.from('articulos').select('*').order('created_at', { ascending: false }),
            supabase.from('ubicaciones').select('*').order('nombre', { ascending: true }),
            supabase.from('movimientos_inventario').select('*').order('fecha_movimiento', { ascending: false }),
            supabase.from('categorias_inventario').select('*').order('nombre', { ascending: true }),
          ]);
        }

        return res.json({
          articulos: resArt.data || [],
          ubicaciones: resUb.data || [],
          movimientos: resMov.data || [],
          categorias: (resCat.data || []).map(c => c.nombre),
        });
      }

      if (resource === 'articulos') {
        const { data, error } = await supabase.from('articulos').select('*').order('created_at', { ascending: false });
        if (error) return res.status(500).json({ error: error.message });
        return res.json({ articulos: data || [] });
      }

      if (resource === 'ubicaciones') {
        const { data, error } = await supabase.from('ubicaciones').select('*').order('nombre', { ascending: true });
        if (error) return res.status(500).json({ error: error.message });
        return res.json({ ubicaciones: data || [] });
      }

      if (resource === 'movimientos') {
        const { data, error } = await supabase.from('movimientos_inventario').select('*').order('fecha_movimiento', { ascending: false });
        if (error) return res.status(500).json({ error: error.message });
        return res.json({ movimientos: data || [] });
      }

      if (resource === 'categorias') {
        const { data, error } = await supabase.from('categorias_inventario').select('*').order('nombre', { ascending: true });
        if (error) return res.status(500).json({ error: error.message });
        return res.json({ categorias: (data || []).map(c => c.nombre) });
      }

      return res.status(400).json({ error: 'Recurso de inventario no válido.' });
    } catch (err) {
      return res.status(500).json({ error: err.message || 'Error al obtener inventario.' });
    }
  }

  // ── POST /api/inventario — Inserción de registros ────────────────────────
  if (req.method === 'POST') {
    if (nivel < 1) return res.status(403).json({ error: 'Sin permiso de escritura.' });

    // Inserción de un nuevo equipo / artículo
    if (resource === 'articulo') {
      const { codigo, nombre, categoria, descripcion, numSerie, estado, ultimaUbicacionId, ultimoResponsable } = req.body;
      if (!codigo?.trim() || !nombre?.trim()) {
        return res.status(400).json({ error: 'El código y nombre son obligatorios.' });
      }

      const { data, error } = await supabase.from('articulos').insert([{
        codigo: codigo.trim(),
        nombre: nombre.trim(),
        categoria: categoria || 'Equipos de Medición',
        descripcion: descripcion?.trim() || null,
        num_serie: numSerie?.trim() || null,
        estado: estado || 'DISPONIBLE',
        ultima_ubicacion_id: ultimaUbicacionId || null,
        ultimo_responsable: ultimoResponsable?.trim() || 'Almacén Central',
        ultimo_uso_fecha: new Date().toISOString()
      }]).select().single();

      if (error) return res.status(500).json({ error: error.message });
      return res.status(201).json({ articulo: data });
    }

    // Registro de un movimiento (Entrada / Salida / Check-In / Check-Out)
    if (resource === 'movimiento') {
      const { articuloId, tipoMovimiento, origenId, destinoId, responsable, observaciones } = req.body;
      if (!articuloId || !destinoId || !responsable?.trim()) {
        return res.status(400).json({ error: 'Artículo, Destino y Responsable son obligatorios.' });
      }

      const { data, error } = await supabase.from('movimientos_inventario').insert([{
        articulo_id: articuloId,
        tipo_movimiento: tipoMovimiento || 'SALIDA',
        origen_id: origenId || null,
        destino_id: destinoId,
        responsable: responsable.trim(),
        fecha_movimiento: new Date().toISOString(),
        observaciones: observaciones?.trim() || null
      }]).select().single();

      if (error) return res.status(500).json({ error: error.message });
      return res.status(201).json({ movimiento: data });
    }

    // Inserción de una nueva ubicación
    if (resource === 'ubicacion') {
      const { nombre, tipo, direccion, responsable } = req.body;
      if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es obligatorio.' });

      const { data, error } = await supabase.from('ubicaciones').insert([{
        nombre: nombre.trim(),
        tipo: tipo || 'SITIO',
        direccion: direccion?.trim() || null,
        responsable: responsable?.trim() || null
      }]).select().single();

      if (error) return res.status(500).json({ error: error.message });
      return res.status(201).json({ ubicacion: data });
    }

    // Inserción de una nueva categoría
    if (resource === 'categoria') {
      const { nombre } = req.body;
      if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es obligatorio.' });

      const { data, error } = await supabase.from('categorias_inventario').insert([{
        nombre: nombre.trim()
      }]).select().single();

      if (error) return res.status(500).json({ error: error.message });
      return res.status(201).json({ categoria: data });
    }
  }

  // ── PUT /api/inventario — Actualización de registros ──────────────────────
  if (req.method === 'PUT' && id) {
    if (nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

    if (resource === 'articulo') {
      const fields = req.body;
      const updateData = {};
      if (fields.codigo) updateData.codigo = fields.codigo.trim();
      if (fields.nombre) updateData.nombre = fields.nombre.trim();
      if (fields.categoria) updateData.categoria = fields.categoria;
      if (fields.descripcion !== undefined) updateData.descripcion = fields.descripcion?.trim() || null;
      if (fields.numSerie !== undefined) updateData.num_serie = fields.numSerie?.trim() || null;
      if (fields.estado) updateData.estado = fields.estado;
      if (fields.ultimaUbicacionId !== undefined) updateData.ultima_ubicacion_id = fields.ultimaUbicacionId;
      if (fields.ultimoResponsable !== undefined) updateData.ultimo_responsable = fields.ultimoResponsable?.trim() || null;

      const { data, error } = await supabase.from('articulos').update(updateData).eq('id', id).select().single();
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ articulo: data });
    }

    if (resource === 'ubicacion') {
      const { nombre, tipo, direccion, responsable } = req.body;
      const { data, error } = await supabase.from('ubicaciones').update({
        nombre: nombre?.trim(),
        tipo: tipo || 'SITIO',
        direccion: direccion?.trim() || null,
        responsable: responsable?.trim() || null
      }).eq('id', id).select().single();

      if (error) return res.status(500).json({ error: error.message });
      return res.json({ ubicacion: data });
    }
  }

  // ── DELETE /api/inventario — Eliminación de registros ─────────────────────
  if (req.method === 'DELETE' && id) {
    if (nivel < 2) return res.status(403).json({ error: 'Se requiere admin para eliminar.' });

    if (resource === 'articulo') {
      const { error } = await supabase.from('articulos').delete().eq('id', id);
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ message: 'Equipo eliminado.' });
    }

    if (resource === 'ubicacion') {
      const { error } = await supabase.from('ubicaciones').delete().eq('id', id);
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ message: 'Ubicación eliminada.' });
    }

    if (resource === 'categoria') {
      const { error } = await supabase.from('categorias_inventario').delete().eq('id', id);
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ message: 'Categoría eliminada.' });
    }
  }

  return res.status(405).json({ error: 'Método no permitido.' });
};
