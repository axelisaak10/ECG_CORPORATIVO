const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express      = require('express');
const cors         = require('cors');
const { createClient } = require('@supabase/supabase-js');
const { randomUUID, randomBytes } = require('crypto');
const bcrypt       = require('bcryptjs');
const jwt          = require('jsonwebtoken');
const nodemailer   = require('nodemailer');

const app = express();
app.use(express.json());
app.use(cors({ origin: ['http://localhost:5173', 'http://localhost:4173'] }));

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const SESSION_LIMIT             = 2;
const SESSION_TTL_HOURS         = Number(process.env.SESSION_TTL_HOURS)         || 24;   // cuántas horas dura una sesión
const SESSION_CLEANUP_INTERVAL  = Number(process.env.SESSION_CLEANUP_INTERVAL_HOURS) || 1;    // cada cuántas horas se hace limpieza global

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET no configurado.');
  return secret;
}

// ── Transporter de Gmail ──────────────────────────────────────────────────────
function createMailTransporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
}

function signToken({ userId, nivel, jti }) {
  return jwt.sign({ sub: userId, nivel, jti }, getSecret(), { expiresIn: `${SESSION_TTL_HOURS}h` });
}

// ── Limpieza periódica global de sesiones expiradas ───────────────────────────
async function cleanExpiredSessions() {
  const expiredBefore = new Date(Date.now() - SESSION_TTL_HOURS * 3600 * 1000).toISOString();
  const { error, count } = await supabase
    .from('sesiones')
    .delete({ count: 'exact' })
    .lt('last_active', expiredBefore);
  if (error) {
    console.error('[Session Cleanup] Error:', error.message);
  } else {
    console.log(`[Session Cleanup] ${new Date().toISOString()} — ${count ?? 0} sesión(es) expirada(s) eliminada(s).`);
  }
}

// Ejecutar inmediatamente al arrancar y luego cada SESSION_CLEANUP_INTERVAL horas
cleanExpiredSessions();
setInterval(cleanExpiredSessions, SESSION_CLEANUP_INTERVAL * 3600 * 1000);

function verifyToken(req) {
  const auth = req.headers['authorization'];
  if (!auth?.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(auth.slice(7), getSecret());
  } catch {
    return null;
  }
}

// ── POST /api/auth/login ──────────────────────────────────────────────────────
app.post('/api/auth/login', async (req, res) => {
  const email    = req.body.email?.trim();
  const password = req.body.password?.trim();

  if (!email || !password)
    return res.status(400).json({ error: 'Correo y contraseña requeridos.' });

  const { data, error } = await supabase
    .from('Usuarios')
    .select('*')
    .eq('Correo', email)
    .single();

  if (error || !data)
    return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });

  // Verificar contraseña con migración automática desde texto plano
  const stored = data['Contraseña'];
  let passwordValid = false;

  if (stored?.startsWith('$2b$') || stored?.startsWith('$2a$')) {
    passwordValid = await bcrypt.compare(password, stored);
  } else {
    passwordValid = stored === password;
    if (passwordValid) {
      const hash = await bcrypt.hash(password, 12);
      await supabase.from('Usuarios').update({ 'Contraseña': hash }).eq('id', data.id);
    }
  }

  if (!passwordValid)
    return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });

  const userId = data.id;

  // Limpiar sesiones expiradas
  const expiredBefore = new Date(Date.now() - SESSION_TTL_HOURS * 3600 * 1000).toISOString();
  await supabase.from('sesiones').delete().eq('usuario_id', userId).lt('last_active', expiredBefore);

  // Contar sesiones activas
  const { count } = await supabase
    .from('sesiones')
    .select('*', { count: 'exact', head: true })
    .eq('usuario_id', userId);

  if (count >= SESSION_LIMIT) {
    return res.status(403).json({
      error: `Ya tienes ${count} sesión${count !== 1 ? 'es' : ''} activa${count !== 1 ? 's' : ''}. Cierra una sesión antes de iniciar otra.`,
      activeSessions: count,
    });
  }

  // Crear sesión y firmar JWT
  const jti = randomUUID();
  await supabase.from('sesiones').insert([{
    usuario_id: userId,
    token:      jti,
    user_agent: req.headers['user-agent'] || null,
  }]);

  const token = signToken({ userId, nivel: data.nivel, jti });

  const rawName = data['Nombre Completo'];
  return res.json({
    user: {
      id:           userId,
      name:         Array.isArray(rawName) ? rawName[0] : rawName,
      email:        data['Correo'],
      role:         data.nivel >= 1 ? 'admin' : 'user',
      nivel:        data.nivel,
      sessionToken: token,
    },
  });
});

// ── POST /api/auth/logout ─────────────────────────────────────────────────────
app.post('/api/auth/logout', async (req, res) => {
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const authHeader = req.headers.authorization || '';
  const headerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const rawTokens = [];
  if (Array.isArray(body?.tokens)) rawTokens.push(...body.tokens);
  if (body?.token) rawTokens.push(body.token);
  if (headerToken) rawTokens.push(headerToken);

  const uniqueTokens = [...new Set(rawTokens.filter(Boolean))];
  if (uniqueTokens.length === 0) return res.status(400).json({ error: 'Token requerido.' });

  for (const token of uniqueTokens) {
    let jti = null;
    try {
      const payload = jwt.verify(token, getSecret(), { ignoreExpiration: true });
      jti = payload?.jti || null;
    } catch {
      try {
        const decoded = jwt.decode(token);
        jti = decoded?.jti || null;
      } catch { /* ignorar */ }
    }
    if (jti) {
      await supabase.from('sesiones').delete().eq('token', jti);
    } else {
      await supabase.from('sesiones').delete().eq('token', token);
    }
  }

  return res.json({ message: 'Sesión cerrada.' });
});

// ── POST /api/auth/heartbeat ──────────────────────────────────────────────────
app.post('/api/auth/heartbeat', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload?.jti || !payload?.sub) return res.status(401).json({ error: 'Sesión inválida.' });

  const nowIso = new Date().toISOString();
  const { data: updated } = await supabase
    .from('sesiones')
    .update({ last_active: nowIso })
    .eq('token', payload.jti)
    .select('id');

  if (!updated || updated.length === 0) {
    await supabase.from('sesiones').upsert([{
      usuario_id: payload.sub,
      token:      payload.jti,
      user_agent: req.headers['user-agent']?.slice(0, 255) || null,
      last_active: nowIso,
    }], { onConflict: 'token' });
  }
  return res.json({ ok: true });
});

// ── POST /api/auth/impersonate ────────────────────────────────────────────────
app.post('/api/auth/impersonate', async (req, res) => {
  const token = (req.headers['authorization'] || '').replace(/^Bearer\s+/i, '') || req.body?.adminToken;
  const { targetUserId } = req.body || {};
  if (!token || !targetUserId)
    return res.status(400).json({ error: 'adminToken y targetUserId requeridos.' });

  let payload;
  try {
    payload = jwt.verify(token, getSecret());
  } catch {
    return res.status(401).json({ error: 'Sesión de administrador inválida.' });
  }

  if (payload.nivel < 3)
    return res.status(403).json({ error: 'Se requiere nivel superadmin.' });

  const { data: target } = await supabase
    .from('Usuarios').select('id, "Nombre Completo", "Correo", nivel, "Telefono", "RFC_CURP", "Empresa", "AvatarURL"').eq('id', targetUserId).maybeSingle();
  if (!target) return res.status(404).json({ error: 'Usuario no encontrado.' });

  const jti = randomUUID();
  const sessionToken = signToken({ userId: target.id, nivel: target.nivel, jti });
  const rawName = target['Nombre Completo'];
  return res.json({
    user: {
      id:         target.id,
      name:       Array.isArray(rawName) ? rawName[0] : rawName,
      email:      target['Correo'],
      role:       target.nivel >= 1 ? 'admin' : 'user',
      nivel:      target.nivel,
      sessionToken,
      telefono:   target['Telefono']  || '',
      rfc_curp:   target['RFC_CURP']  || '',
      empresa:    target['Empresa']   || '',
      avatar_url: target['AvatarURL'] || '',
    },
  });
});

// ── POST /api/auth/register ───────────────────────────────────────────────────
app.post('/api/auth/register', async (req, res) => {
  const name     = req.body.name?.trim();
  const email    = req.body.email?.trim();
  const password = req.body.password?.trim();
  const telefono = req.body.telefono?.trim() || null;
  const rfcCurp  = req.body.rfc_curp?.trim().toUpperCase() || null;
  const empresa  = req.body.empresa?.trim() || null;

  if (!name || !email || !password)
    return res.status(400).json({ error: 'Todos los campos son requeridos.' });

  const { data: existing } = await supabase
    .from('Usuarios').select('id').eq('Correo', email).maybeSingle();
  if (existing)
    return res.status(409).json({ error: 'Ya existe una cuenta con ese correo.' });

  const { data: maxRow } = await supabase
    .from('Usuarios').select('id').order('id', { ascending: false }).limit(1).maybeSingle();
  const nextId = maxRow ? (maxRow.id + 1) : 1;

  const hash = await bcrypt.hash(password, 12);

  const { error } = await supabase.from('Usuarios').insert([{
    id: nextId,
    'Nombre Completo': [name],
    'Correo': email,
    'Contraseña': hash,
    'nivel': 0,
    'Telefono': telefono,
    'RFC_CURP': rfcCurp,
    'Empresa': empresa,
  }]);

  if (error) {
    console.error('Supabase insert error:', error);
    return res.status(500).json({ error: 'Error al crear la cuenta.' });
  }

  return res.status(201).json({ message: 'Cuenta creada exitosamente.' });
});

// ── POST /api/auth/forgot-password ───────────────────────────────────────────
// Recibe { email } → genera token seguro → envía email con enlace de recuperación
app.post('/api/auth/forgot-password', async (req, res) => {
  const email = req.body.email?.trim()?.toLowerCase();
  if (!email) return res.status(400).json({ error: 'El correo es requerido.' });

  // Siempre respondemos 200 para no revelar si el correo existe
  const genericMsg = { message: 'Si ese correo está registrado, recibirás un enlace en breve.' };

  try {
    const { data: user } = await supabase
      .from('Usuarios')
      .select('id, "Nombre Completo"')
      .eq('Correo', email)
      .maybeSingle();

    if (!user) return res.json(genericMsg);

    // Invalida tokens anteriores del mismo usuario
    await supabase.from('password_resets').update({ used: true }).eq('usuario_id', user.id).eq('used', false);

    // Genera token seguro de 64 caracteres hex
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hora

    const { error: insertError } = await supabase.from('password_resets').insert([{
      usuario_id: user.id,
      token,
      expires_at: expiresAt,
      used: false,
    }]);

    if (insertError) {
      console.error('[forgot-password] insert error:', insertError.message);
      return res.json(genericMsg);
    }

    // Construir enlace
    const appUrl = process.env.APP_URL || 'http://localhost:5173';
    const resetLink = `${appUrl}/reset-password?token=${token}`;

    // Nombre del usuario
    const rawName = user['Nombre Completo'];
    const nombre = Array.isArray(rawName) ? rawName[0] : (rawName || 'Usuario');

    // Enviar correo vía Gmail
    const transporter = createMailTransporter();
    await transporter.sendMail({
      from: `"ECG Corporativo" <${process.env.GMAIL_USER}>`,
      to: email,
      subject: 'Recuperación de contraseña — ECG Corporativo',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #1e293b;">
          <div style="background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding: 32px; border-radius: 12px 12px 0 0; text-align: center;">
            <h1 style="color: white; margin: 0; font-size: 22px; font-weight: 900;">ECG <span style="color: #93c5fd; font-weight: 300;">Corporativo</span></h1>
            <p style="color: #93c5fd; margin: 6px 0 0; font-size: 13px;">Portal Empresarial</p>
          </div>
          <div style="background: #ffffff; padding: 32px; border: 1px solid #e2e8f0; border-top: none;">
            <h2 style="margin: 0 0 8px; font-size: 18px;">Hola, ${nombre}</h2>
            <p style="color: #64748b; font-size: 14px; line-height: 1.6; margin: 0 0 24px;">
              Recibimos una solicitud para restablecer la contraseña de tu cuenta.<br />
              Si no fuiste tú, puedes ignorar este correo.
            </p>
            <div style="text-align: center; margin: 28px 0;">
              <a href="${resetLink}"
                 style="background: linear-gradient(135deg, #1e40af, #3b82f6); color: white; padding: 14px 32px;
                        border-radius: 8px; text-decoration: none; font-weight: 700; font-size: 15px;
                        display: inline-block; letter-spacing: 0.3px;">
                Restablecer contraseña
              </a>
            </div>
            <p style="color: #94a3b8; font-size: 12px; margin: 24px 0 0; text-align: center;">
              Este enlace expira en <strong>1 hora</strong>. Solo puede usarse una vez.
            </p>
            <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
            <p style="color: #cbd5e1; font-size: 11px; text-align: center; margin: 0;">
              Si el botón no funciona, copia y pega este enlace en tu navegador:<br />
              <span style="color: #3b82f6; word-break: break-all;">${resetLink}</span>
            </p>
          </div>
        </div>
      `,
    });

    console.log(`[forgot-password] Email enviado a: ${email}`);
  } catch (err) {
    console.error('[forgot-password] Error:', err.message);
    // No revelamos el error al cliente
  }

  return res.json(genericMsg);
});

// ── POST /api/auth/reset-password ─────────────────────────────────────────────
// Recibe { token, newPassword } → valida token → actualiza contraseña
app.post('/api/auth/reset-password', async (req, res) => {
  const { token, newPassword } = req.body;

  if (!token || !newPassword)
    return res.status(400).json({ error: 'Token y nueva contraseña son requeridos.' });
  if (newPassword.length < 8)
    return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });

  // Buscar token válido (no usado y no expirado)
  const { data: resetRecord, error: findError } = await supabase
    .from('password_resets')
    .select('id, usuario_id, expires_at, used')
    .eq('token', token)
    .maybeSingle();

  if (findError || !resetRecord)
    return res.status(400).json({ error: 'El enlace de recuperación es inválido o ha expirado.' });
  if (resetRecord.used)
    return res.status(400).json({ error: 'Este enlace ya fue utilizado. Solicita uno nuevo.' });
  if (new Date(resetRecord.expires_at) < new Date())
    return res.status(400).json({ error: 'El enlace ha expirado. Solicita uno nuevo.' });

  // Actualizar contraseña
  const hash = await bcrypt.hash(newPassword, 12);
  const { error: updateError } = await supabase
    .from('Usuarios')
    .update({ 'Contraseña': hash })
    .eq('id', resetRecord.usuario_id);

  if (updateError)
    return res.status(500).json({ error: 'Error al actualizar la contraseña.' });

  // Marcar token como usado
  await supabase.from('password_resets').update({ used: true }).eq('id', resetRecord.id);

  // Cerrar todas las sesiones activas del usuario por seguridad
  await supabase.from('sesiones').delete().eq('usuario_id', resetRecord.usuario_id);

  console.log(`[reset-password] Contraseña actualizada para usuario_id: ${resetRecord.usuario_id}`);
  return res.json({ message: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.' });
});

// ── /api/users (Gestión de usuarios y anuncios) ──────────────────────────────
app.all('/api/users', async (req, res) => {
  const resource = req.query?.resource;

  // ── RECURSO: ANUNCIOS (?resource=anuncios) ──────────────────────────────
  if (resource === 'anuncios') {
    // GET público (sin token) — anuncios activos por destino
    if (req.method === 'GET' && (!req.headers.authorization || req.query.destino)) {
      const destino = req.query.destino;
      const today   = new Date().toISOString().split('T')[0];
      let query = supabase
        .from('anuncios')
        .select('id,titulo,subtitulo,cuerpo,tipo,icono,badge,destino,cta_texto,cta_link,imagen_url,fecha_fin,activo,solo_imagen')
        .eq('activo', true)
        .or(`fecha_fin.is.null,fecha_fin.gte.${today}`)
        .order('created_at', { ascending: false });
      if (destino) query = query.eq('destino', destino);
      const { data, error } = await query;
      if (error) return res.json({ anuncios: [] });
      return res.json({ anuncios: data || [] });
    }

    const payload = verifyToken(req);
    if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
    const { sub: userId, nivel } = payload;

    if (req.method === 'GET') {
      if (nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
      const { data, error } = await supabase.from('anuncios').select('*').order('created_at', { ascending: false });
      if (error) return res.status(500).json({ error: 'Error al obtener anuncios.' });
      return res.json({ anuncios: data || [] });
    }

    if (req.method === 'POST') {
      if (nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
      const { titulo, subtitulo, cuerpo, tipo, icono, badge, destino, cta_texto, cta_link, imagen_url, fecha_fin, activo, solo_imagen } = req.body;
      let finalTitulo = titulo?.trim();
      let finalCuerpo = cuerpo?.trim();
      if (solo_imagen) {
        if (!imagen_url?.trim()) return res.status(400).json({ error: 'La URL de la imagen es requerida.' });
        if (!finalTitulo) finalTitulo = 'Anuncio de Imagen';
        if (!finalCuerpo) finalCuerpo = 'Contenido de imagen';
      } else {
        if (!finalTitulo) return res.status(400).json({ error: 'El título es requerido.' });
        if (!finalCuerpo) return res.status(400).json({ error: 'El cuerpo es requerido.' });
      }

      const { data: userRow } = await supabase.from('Usuarios').select('"Nombre Completo"').eq('id', userId).maybeSingle();
      const rawName = userRow?.['Nombre Completo'];
      const userName = Array.isArray(rawName) ? rawName[0] : (rawName || 'Desconocido');

      const { data, error } = await supabase.from('anuncios').insert([{
        titulo: finalTitulo, subtitulo: subtitulo?.trim() || '',
        cuerpo: finalCuerpo, tipo: tipo || 'aviso', icono: icono || 'Bell',
        badge: badge?.trim() || '', destino: destino || 'portal',
        cta_texto: cta_texto?.trim() || '', cta_link: cta_link?.trim() || '',
        imagen_url: imagen_url?.trim() || '', fecha_fin: fecha_fin || null,
        activo: activo !== undefined ? activo : true,
        solo_imagen: !!solo_imagen,
        creado_por: userName, usuario_id: userId,
      }]).select().single();
      if (error) return res.status(500).json({ error: error.message || 'Error al crear anuncio.' });
      return res.status(201).json({ anuncio: data });
    }

    if (req.method === 'PATCH') {
      if (nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
      const id = req.query.id;
      if (!id) return res.status(400).json({ error: 'ID requerido.' });
      const allowed = ['titulo','subtitulo','cuerpo','tipo','icono','badge','destino','cta_texto','cta_link','imagen_url','fecha_fin','activo','solo_imagen'];
      const updates = {};
      for (const k of allowed) { if (k in req.body) updates[k] = req.body[k]; }
      const { data, error } = await supabase.from('anuncios').update(updates).eq('id', id).select().single();
      if (error) return res.status(500).json({ error: error.message || 'Error al actualizar.' });
      return res.json({ anuncio: data });
    }

    if (req.method === 'DELETE') {
      if (nivel < 2) return res.status(403).json({ error: 'Se requiere Admin.' });
      const id = req.query.id;
      if (!id) return res.status(400).json({ error: 'ID requerido.' });
      const { error } = await supabase.from('anuncios').delete().eq('id', id);
      if (error) return res.status(500).json({ error: error.message || 'Error al eliminar.' });
      return res.json({ ok: true });
    }
  }

  // ── RECURSO: USUARIOS ───────────────────────────────────────────────────────
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });

  if (req.method === 'GET') {
    if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
    const { data, error } = await supabase
      .from('Usuarios').select('id, "Nombre Completo", "Correo", nivel').order('id', { ascending: true });
    if (error) return res.status(500).json({ error: 'Error al obtener usuarios.' });

    const users = (data || []).map(u => {
      const rawName = u['Nombre Completo'];
      return {
        id:    u.id,
        name:  Array.isArray(rawName) ? rawName[0] : rawName,
        email: u['Correo'],
        nivel: u.nivel,
        role:  u.nivel >= 3 ? 'superadmin' : u.nivel >= 2 ? 'admin' : u.nivel >= 1 ? 'trabajador' : 'user',
      };
    });
    return res.json({ users });
  }

  if (req.method === 'PUT') {
    if (payload.nivel < 3) return res.status(403).json({ error: 'Se requiere superadmin.' });
    const { id, nivel } = req.body;
    if (id == null || nivel == null) return res.status(400).json({ error: 'id y nivel requeridos.' });
    const { error } = await supabase.from('Usuarios').update({ nivel: Number(nivel) }).eq('id', id);
    if (error) return res.status(500).json({ error: 'Error al actualizar usuario.' });
    return res.json({ message: 'Nivel actualizado.' });
  }

  if (req.method === 'DELETE') {
    if (payload.nivel < 3) return res.status(403).json({ error: 'Se requiere superadmin.' });
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: 'id requerido.' });
    const { error } = await supabase.from('Usuarios').delete().eq('id', id);
    if (error) return res.status(500).json({ error: 'Error al eliminar usuario.' });
    return res.json({ message: 'Usuario eliminado.' });
  }

  return res.status(405).json({ error: 'Método no permitido.' });
});

// ── GET /api/tareas ───────────────────────────────────────────────────────────
app.get('/api/tareas', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

  const { data, error } = await supabase.from('tickets').select('*').order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: 'Error al obtener tareas.' });
  return res.json({ tareas: data || [] });
});

// ── POST /api/tareas ──────────────────────────────────────────────────────────
app.post('/api/tareas', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere superadmin para crear tareas.' });

  const { titulo, cliente, descripcion, prioridad, estado, grupo, asignado_a, fecha_limite } = req.body;
  if (!titulo?.trim()) return res.status(400).json({ error: 'El título es requerido.' });

  const { data, error } = await supabase
    .from('tickets')
    .insert([{
      id:           randomUUID(),
      titulo:       titulo.trim(),
      cliente:      cliente?.trim() || null,
      descripcion:  descripcion?.trim() || '',
      prioridad:    prioridad   || 'media',
      estado:       estado      || 'pendiente',
      grupo:        grupo       || 'Operaciones',
      asignado_a:   asignado_a  || null,
      fecha_limite: fecha_limite || null,
      usuario_id:   payload.sub,
    }])
    .select().single();

  if (error) { console.error('Supabase tareas insert error:', error); return res.status(500).json({ error: error.message || 'Error al crear tarea.' }); }
  return res.status(201).json({ tarea: data });
});

// ── PATCH /api/tareas/:id ─────────────────────────────────────────────────────
app.patch('/api/tareas/:id', async (req, res) => {
  try {
    const payload = verifyToken(req);
    if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
    if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

    const { id } = req.params;
    const fields = req.body;
    let updateData = {};

    if (payload.nivel >= 2) {
      if (fields.titulo       !== undefined) updateData.titulo       = fields.titulo;
      if (fields.cliente      !== undefined) updateData.cliente      = fields.cliente ? String(fields.cliente).trim() : null;
      if (fields.descripcion  !== undefined) updateData.descripcion  = fields.descripcion;
      if (fields.prioridad    !== undefined) updateData.prioridad    = fields.prioridad;
      if (fields.estado       !== undefined) updateData.estado       = fields.estado;
      if (fields.grupo        !== undefined) updateData.grupo        = fields.grupo;
      if (fields.asignado_a   !== undefined) updateData.asignado_a   = fields.asignado_a || null;
      if (fields.fecha_limite !== undefined) updateData.fecha_limite = fields.fecha_limite || null;
    } else {
      if (fields.estado === undefined)
        return res.status(403).json({ error: 'Admin solo puede cambiar el estado de la tarea.' });
      updateData.estado = fields.estado;
    }
    updateData.updated_at = new Date().toISOString();

    const { data, error } = await supabase.from('tickets').update(updateData).eq('id', id).select().single();
    if (error) { console.error('Supabase PATCH error:', error); return res.status(500).json({ error: error.message || 'Error al actualizar tarea.' }); }
    return res.json({ tarea: data });
  } catch (err) {
    console.error('PATCH /api/tareas/:id error:', err);
    return res.status(500).json({ error: err.message || 'Error interno.' });
  }
});

// ── DELETE /api/tareas/:id ────────────────────────────────────────────────────
app.delete('/api/tareas/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere superadmin para eliminar tareas.' });

  const { id } = req.params;
  const { error } = await supabase.from('tickets').delete().eq('id', id);
  if (error) return res.status(500).json({ error: 'Error al eliminar tarea.' });
  return res.json({ message: 'Tarea eliminada.' });
});

// ── POST /api/contacto ────────────────────────────────────────────────────────
app.post('/api/contacto', async (req, res) => {
  const { nombre, correo, mensaje, empresa } = req.body;
  if (!nombre?.trim() || !correo?.trim() || !mensaje?.trim())
    return res.status(400).json({ error: 'nombre, correo y mensaje son requeridos.' });

  const { error } = await supabase.from('mensajes_contacto').insert([{
    nombre:  nombre.trim(),
    correo:  correo.trim(),
    mensaje: mensaje.trim(),
    empresa: empresa?.trim() || null,
  }]);
  if (error) return res.status(500).json({ error: 'Error al guardar el mensaje.' });
  return res.json({ message: 'Mensaje enviado correctamente.' });
});

// ── GET /api/contacto ─────────────────────────────────────────────────────────
app.get('/api/contacto', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

  const { data, error } = await supabase
    .from('mensajes_contacto').select('*').order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: 'Error al obtener mensajes.' });
  return res.json({ mensajes: data || [] });
});

// ── PATCH /api/contacto/:id ───────────────────────────────────────────────────
app.patch('/api/contacto/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

  const { id } = req.params;
  const { error } = await supabase.from('mensajes_contacto').update({ leido: true }).eq('id', id);
  if (error) return res.status(500).json({ error: 'Error al marcar como leído.' });
  return res.json({ message: 'Marcado como leído.' });
});

// ── DELETE /api/contacto/:id ──────────────────────────────────────────────────
app.delete('/api/contacto/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });

  const { id } = req.params;
  const { error } = await supabase.from('mensajes_contacto').delete().eq('id', id);
  if (error) return res.status(500).json({ error: 'Error al eliminar mensaje.' });
  return res.json({ message: 'Mensaje eliminado.' });
});

// ── GET/POST/PUT/DELETE /api/catalogo ────────────────────────────────────────
// Versión local que replica api/catalogo.js de Vercel
app.all('/api/catalogo', async (req, res) => {
  const r      = req.query.r;
  const id     = req.query.id;
  const method = req.method;

  // Endpoints públicos (sin auth)
  if (method === 'GET') {
    if (r === 'etapas') {
      const { data, error } = await supabase.from('etapas_config').select('*').order('orden').order('created_at');
      if (error) return res.status(500).json({ error: 'Error al obtener etapas.' });
      return res.json({ etapas: data || [] });
    }
    if (r === 'gantt_publico') {
      const clienteQ = (req.query.cliente || '').trim();
      if (!clienteQ) return res.json({ proyecto: null, tareas: [] });
      const { data: proyectos } = await supabase
        .from('gantt_proyectos').select('*')
        .ilike('nombre', `%${clienteQ}%`).limit(1);
      if (!proyectos?.length) return res.json({ proyecto: null, tareas: [] });
      const proy = proyectos[0];
      const { data: tareas } = await supabase
        .from('gantt_tareas').select('*')
        .eq('proyecto_id', proy.id).order('orden');
      return res.json({ proyecto: proy, tareas: tareas || [] });
    }
    if (r === 'empleados' || r === 'usuarios_kiosco') {
      // Filtrar únicamente los usuarios activos que son trabajador (nivel 1), admin (nivel 2) y super admin (nivel 3)
      const { data, error } = await supabase
        .from('Usuarios')
        .select('id, "Nombre Completo", "Correo", nivel, "AvatarURL"')
        .gte('nivel', 1)
        .is('deleted_at', null)
        .order('id', { ascending: true });
      if (error) return res.status(500).json({ error: error.message });

      const defaultPhotos = {
        'erasmo': '/assets/miembros/erasmo_cuaya.jpeg',
        'adelfo': '/assets/miembros/adelfo.jpeg',
        'axel': '/assets/miembros/axel.jpeg',
        'rayo': '/assets/miembros/maria_rayo.jpeg',
        'maria': '/assets/miembros/maria_rayo.jpeg',
        'francisco': '/assets/miembros/francisco.jpeg',
        'roberto': '/assets/miembros/roberto.jpeg'
      };

      const empleados = (data || [])
        .filter((u) => {
          const rawName = u['Nombre Completo'];
          const nombre = (Array.isArray(rawName) ? rawName[0] : (rawName || '')).toLowerCase();
          const email = (u['Correo'] || '').toLowerCase();
          // Excluir a César, Jess, Pedro, Juanito y Abel del checador
          if (nombre.includes('cesar') || email.includes('cesar')) return false;
          if (nombre.includes('jess') || email.includes('jess')) return false;
          if (nombre.includes('pedro') || nombre.includes('juanito')) return false;
          if (nombre.includes('abel') || email.includes('abel')) return false;
          return true;
        })
        .map((u) => {
          const rawName = u['Nombre Completo'];
          const nombre = Array.isArray(rawName) ? rawName[0] : (rawName || 'Colaborador');
          const role = u.nivel >= 3 ? 'Super Admin' : u.nivel >= 2 ? 'Administrador' : 'Trabajador';
          const lower = nombre.toLowerCase();
          let foto = u['AvatarURL'] || '';
          if (!foto) {
            for (const [key, path] of Object.entries(defaultPhotos)) {
              if (lower.includes(key)) { foto = path; break; }
            }
          }
          if (!foto) foto = '/assets/logos/Corporativo.png';

          let apodo = nombre.split(' ')[0];
          if (lower.includes('rayo') || lower.includes('maria')) apodo = 'Rayo';
          if (lower.includes('erasmo')) apodo = 'Erasmo';
          if (lower.includes('francisco')) apodo = 'Francisco';
          if (lower.includes('roberto')) apodo = 'Roberto';

          return {
            id: String(u.id),
            nombre,
            apodo,
            puesto: role,
            foto_url: foto,
            nivel: u.nivel
          };
        });

      return res.json({ empleados });
    }
    if (r === 'asistencias') {
      const { fecha, fecha_inicio, fecha_fin, usuario_id, all } = req.query;
      let q = supabase.from('asistencias').select('*');

      if (fecha_inicio || fecha_fin || usuario_id || all === '1') {
        if (fecha_inicio) q = q.gte('fecha', fecha_inicio);
        if (fecha_fin)    q = q.lte('fecha', fecha_fin);
        if (usuario_id)   q = q.eq('usuario_id', Number(usuario_id));
        q = q.order('fecha', { ascending: false }).order('created_at', { ascending: false }).limit(2000);
      } else {
        const fechaTarget = fecha || new Date().toISOString().split('T')[0];
        q = q.eq('fecha', fechaTarget).order('created_at', { ascending: false });
      }

      const { data, error } = await q;
      if (error) {
        if (error.code === '42P01') {
          return res.json({ asistencias: [], warning: 'Tabla asistencias aún no creada en Supabase' });
        }
        return res.status(500).json({ error: error.message });
      }
      const asistencias = (data || []).map(a => ({
        ...a,
        empleado_id: String(a.usuario_id || a.empleado_id),
        usuario_id: String(a.usuario_id || a.empleado_id),
        empleado_nombre: a.usuario_nombre || a.empleado_nombre,
        usuario_nombre: a.usuario_nombre || a.empleado_nombre,
      }));
      return res.json({ asistencias });
    }
  }

  // Registro de asistencia (Kiosco / PWA)
  if (method === 'POST' && r === 'asistencias') {
    const { empleado_id, usuario_id, empleado_nombre, usuario_nombre, tipo, fecha, hora } = req.body;
    const uid = usuario_id || empleado_id;
    if (!uid) return res.status(400).json({ error: 'usuario_id requerido.' });

    let horaFinal = hora;
    if (!horaFinal) {
      horaFinal = new Date().toTimeString().split(' ')[0];
    } else {
      const match = String(horaFinal).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?|am|pm)?/i);
      if (match) {
        let [_, h, m, s, meridian] = match;
        let hh = parseInt(h, 10);
        if (meridian) {
          const isPM = /p/i.test(meridian);
          if (isPM && hh < 12) hh += 12;
          if (!isPM && hh === 12) hh = 0;
        }
        horaFinal = `${String(hh).padStart(2, '0')}:${m}:${s || '00'}`;
      }
    }

    const { data, error } = await supabase.from('asistencias')
      .insert([{
        usuario_id: Number(uid),
        usuario_nombre: usuario_nombre || empleado_nombre || 'Colaborador',
        tipo: tipo || 'entrada',
        fecha: fecha || new Date().toISOString().split('T')[0],
        hora: horaFinal
      }])
      .select()
      .maybeSingle();

    if (error) {
      if (error.code === '23505') {
        return res.status(409).json({ error: 'Ya existe un registro para este empleado en esta fecha y tipo.' });
      }
      if (error.code === '42P01') {
        return res.status(500).json({ 
          error: 'La tabla "asistencias" no ha sido creada en la base de datos de Supabase. Ejecuta el script create_asistencias.sql en el SQL Editor de Supabase.',
          code: 'TABLE_NOT_FOUND'
        });
      }
      return res.status(500).json({ error: error.message });
    }
    return res.status(201).json({ asistencia: data });
  }

  const p = verifyToken(req);
  if (!p) return res.status(401).json({ error: 'Token inválido o expirado.' });

  // ── Personal para lista de asistencia (trabajadores, admins y superadmins) ──
  if (r === 'personal_asistencia') {
    if (p.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
    if (method === 'GET') {
      const { data, error } = await supabase
        .from('Usuarios')
        .select('id, "Nombre Completo", "Correo", nivel, "AvatarURL"')
        .gte('nivel', 1)
        .is('deleted_at', null)
        .order('nivel', { ascending: false })
        .order('id', { ascending: true });
      if (error) return res.status(500).json({ error: error.message });

      const defaultPhotos = {
        'erasmo': '/assets/miembros/erasmo_cuaya.jpeg',
        'adelfo': '/assets/miembros/adelfo.jpeg',
        'axel': '/assets/miembros/axel.jpeg',
        'rayo': '/assets/miembros/maria_rayo.jpeg',
        'maria': '/assets/miembros/maria_rayo.jpeg',
        'francisco': '/assets/miembros/francisco.jpeg',
        'roberto': '/assets/miembros/roberto.jpeg'
      };

      const personal = (data || []).map((u) => {
        const rawName = u['Nombre Completo'];
        const nombre = Array.isArray(rawName) ? rawName[0] : (rawName || 'Colaborador');
        const rol = u.nivel >= 3 ? 'Super Admin' : u.nivel >= 2 ? 'Administrador' : 'Trabajador';
        const lower = nombre.toLowerCase();
        let foto = u['AvatarURL'] || '';
        if (!foto) {
          for (const [key, path] of Object.entries(defaultPhotos)) {
            if (lower.includes(key)) { foto = path; break; }
          }
        }
        return {
          id: String(u.id),
          nombre,
          correo: u['Correo'] || '',
          nivel: u.nivel,
          rol,
          foto_url: foto,
        };
      });
      return res.json({ personal });
    }
  }

  // ── Gestión de asistencias (EXCLUSIVO Super Administrador, nivel >= 3) ──────
  if (r === 'asistencias_admin') {
    if (p.nivel < 3) {
      return res.status(403).json({ error: 'Solo el Super Administrador puede registrar, editar o eliminar asistencias.' });
    }

    const normalizeHora = (horaVal) => {
      if (!horaVal) return new Date().toTimeString().split(' ')[0];
      const match = String(horaVal).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?|am|pm)?/i);
      if (!match) return String(horaVal).trim();
      let [, h, m, s, meridian] = match;
      let hh = parseInt(h, 10);
      if (meridian) {
        const isPM = /p/i.test(meridian);
        if (isPM && hh < 12) hh += 12;
        if (!isPM && hh === 12) hh = 0;
      }
      return `${String(hh).padStart(2, '0')}:${m}:${s || '00'}`;
    };

    if (method === 'POST') {
      const { usuario_id, empleado_id, usuario_nombre, empleado_nombre, tipo, fecha, hora, overwrite } = req.body;
      const uid = usuario_id || empleado_id;
      if (!uid) return res.status(400).json({ error: 'usuario_id requerido.' });
      const tipoVal = tipo === 'salida' ? 'salida' : 'entrada';
      const fechaVal = fecha || new Date().toISOString().split('T')[0];
      const horaFinal = normalizeHora(hora);

      const row = {
        usuario_id: Number(uid),
        usuario_nombre: (usuario_nombre || empleado_nombre || 'Colaborador').trim(),
        tipo: tipoVal,
        fecha: fechaVal,
        hora: horaFinal,
        dispositivo: 'panel-superadmin',
      };

      const query = overwrite
        ? supabase.from('asistencias').upsert([row], { onConflict: 'usuario_id,fecha,tipo' }).select().maybeSingle()
        : supabase.from('asistencias').insert([row]).select().maybeSingle();

      const { data, error } = await query;
      if (error) {
        if (error.code === '23505') {
          return res.status(409).json({ error: `Ya existe un registro de ${tipoVal} para este usuario en la fecha ${fechaVal}.` });
        }
        return res.status(500).json({ error: error.message });
      }
      return res.status(201).json({
        asistencia: {
          ...data,
          empleado_id: String(data.usuario_id),
          usuario_id: String(data.usuario_id),
          empleado_nombre: data.usuario_nombre,
        },
      });
    }

    if (method === 'PUT' && id) {
      const { hora, fecha, tipo, usuario_nombre } = req.body;
      const updateData = { dispositivo: 'panel-superadmin' };
      if (hora !== undefined) updateData.hora = normalizeHora(hora);
      if (fecha) updateData.fecha = fecha;
      if (tipo && ['entrada', 'salida'].includes(tipo)) updateData.tipo = tipo;
      if (usuario_nombre?.trim()) updateData.usuario_nombre = usuario_nombre.trim();

      const { data, error } = await supabase
        .from('asistencias')
        .update(updateData)
        .eq('id', id)
        .select()
        .maybeSingle();

      if (error) {
        if (error.code === '23505') {
          return res.status(409).json({ error: 'Ya existe otro registro de ese tipo en la misma fecha para este usuario.' });
        }
        return res.status(500).json({ error: error.message });
      }
      if (!data) return res.status(404).json({ error: 'Registro de asistencia no encontrado.' });
      return res.json({
        asistencia: {
          ...data,
          empleado_id: String(data.usuario_id),
          usuario_id: String(data.usuario_id),
          empleado_nombre: data.usuario_nombre,
        },
      });
    }

    if (method === 'DELETE' && id) {
      const { error } = await supabase.from('asistencias').delete().eq('id', id);
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ message: 'Registro de asistencia eliminado.' });
    }
  }

  // ── Clientes ──────────────────────────────────────────────────────────────
  if (r === 'clientes') {
    if (method === 'GET') {
      const { data, error } = await supabase.from('clientes').select('*').order('nombre');
      if (error) return res.status(500).json({ error: 'Error al obtener clientes.' });
      return res.json({ clientes: data || [] });
    }
    if (method === 'POST') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { nombre, empresa, correo, telefono } = req.body;
      if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
      const { data, error } = await supabase.from('clientes')
        .insert([{ nombre: nombre.trim(), empresa: empresa?.trim() || null, correo: correo?.trim() || null, telefono: telefono?.trim() || null }])
        .select().single();
      if (error) return res.status(500).json({ error: 'Error al crear cliente.' });
      return res.status(201).json({ cliente: data });
    }
    if (method === 'PUT') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { nombre, empresa, correo, telefono } = req.body;
      const { data, error } = await supabase.from('clientes')
        .update({ nombre: nombre?.trim(), empresa: empresa?.trim() || null, correo: correo?.trim() || null, telefono: telefono?.trim() || null })
        .eq('id', id).select().single();
      if (error) return res.status(500).json({ error: 'Error al actualizar cliente.' });
      return res.json({ cliente: data });
    }
    if (method === 'DELETE') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { error } = await supabase.from('clientes').delete().eq('id', id);
      if (error) return res.status(500).json({ error: 'Error al eliminar cliente.' });
      return res.json({ message: 'Cliente eliminado.' });
    }
  }

  // ── Artículos ─────────────────────────────────────────────────────────────
  if (r === 'articulos') {
    if (method === 'GET') {
      const { data, error } = await supabase.from('vista_articulos_completo').select('*').order('nombre');
      if (error) {
        const { data: dataOrig, error: errorOrig } = await supabase.from('articulos_catalogo').select('*').order('nombre');
        if (errorOrig) return res.status(500).json({ error: 'Error al obtener artículos.' });
        return res.json({ articulos: dataOrig || [] });
      }
      return res.json({ articulos: data || [] });
    }
    if (method === 'POST') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { nombre, precio, unidad, categoria, codigo, tabla_origen } = req.body;
      if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
      const targetTable = tabla_origen || 'articulos_catalogo';
      const insertData = {
        precio: Number(precio) || 0,
        unidad: unidad?.trim() || 'pza',
        codigo: codigo?.trim() || null,
      };
      if (targetTable === 'articulos_catalogo') {
        insertData.nombre = nombre.trim();
        insertData.tabla_origen = 'articulos_catalogo';
        if (categoria?.trim()) insertData.categoria = categoria.trim();
      } else {
        insertData.descripcion = nombre.trim();
        if (categoria?.trim()) insertData.categoria = categoria.trim();
      }
      let { data, error } = await supabase.from(targetTable)
        .insert([insertData])
        .select().single();
      if (error && targetTable === 'articulos_catalogo' && (error.code === '42703' || error.code === 'PGRST204')) {
        delete insertData.categoria;
        ({ data, error } = await supabase.from(targetTable)
          .insert([insertData])
          .select().single());
      }
      if (error) return res.status(500).json({ error: `Error al crear artículo: ${error.message}` });
      return res.status(201).json({
        articulo: {
          ...data,
          nombre: data.nombre || data.descripcion,
          categoria: data.categoria || categoria?.trim() || 'Otros',
          tabla_origen: targetTable,
        }
      });
    }
    if (method === 'PUT') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { nombre, precio, unidad, tabla_origen, codigo, categoria } = req.body;
      if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
      let targetTable = tabla_origen;
      if (!targetTable) {
        const { data: found } = await supabase
          .from('vista_articulos_completo')
          .select('tabla_origen')
          .eq('id', id)
          .maybeSingle();
        targetTable = found?.tabla_origen || 'articulos_catalogo';
      }
      const updateData = {
        precio: Number(precio) || 0,
        unidad: unidad?.trim() || 'pza',
        codigo: codigo?.trim() || null,
      };
      if (targetTable === 'articulos_catalogo') {
        updateData.nombre = nombre.trim();
        if (categoria !== undefined) updateData.categoria = categoria?.trim() || 'Otros';
      } else {
        updateData.descripcion = nombre.trim();
        if (categoria !== undefined) updateData.categoria = categoria?.trim() || null;
      }
      let { data, error } = await supabase.from(targetTable)
        .update(updateData)
        .eq('id', id).select().single();
      if (error && targetTable === 'articulos_catalogo' && (error.code === '42703' || error.code === 'PGRST204')) {
        delete updateData.categoria;
        ({ data, error } = await supabase.from(targetTable)
          .update(updateData)
          .eq('id', id).select().single());
      }
      if (error) return res.status(500).json({ error: `Error al actualizar artículo: ${error.message}` });
      return res.json({
        articulo: {
          ...data,
          nombre: data.nombre || data.descripcion,
          categoria: data.categoria || categoria?.trim() || 'Otros',
          tabla_origen: targetTable,
        }
      });
    }
    if (method === 'DELETE') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      let targetTable = req.query.tabla;
      if (!targetTable || targetTable === 'undefined') {
        const { data: found } = await supabase
          .from('vista_articulos_completo')
          .select('tabla_origen')
          .eq('id', id)
          .maybeSingle();
        targetTable = found?.tabla_origen || 'articulos_catalogo';
      }
      const { error } = await supabase.from(targetTable).delete().eq('id', id);
      if (error) return res.status(500).json({ error: `Error al eliminar artículo: ${error.message}` });
      return res.json({ message: 'Artículo eliminado.' });
    }
  }

  // ── Herramientas ──────────────────────────────────────────────────────────
  if (r === 'herramientas') {
    if (method === 'GET') {
      const { data, error } = await supabase.from('herramientas_catalogo').select('*').order('nombre');
      if (error) return res.status(500).json({ error: 'Error al obtener herramientas.' });
      return res.json({ herramientas: data || [] });
    }
    if (method === 'POST') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { nombre, precio_renta_diaria, unidad } = req.body;
      const { data, error } = await supabase.from('herramientas_catalogo')
        .insert([{ nombre: nombre?.trim(), precio_renta_diaria: Number(precio_renta_diaria) || 0, unidad: unidad?.trim() || 'pza' }])
        .select().single();
      if (error) return res.status(500).json({ error: 'Error al crear herramienta.' });
      return res.status(201).json({ herramienta: data });
    }
    if (method === 'PUT') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { nombre, precio_renta_diaria, unidad } = req.body;
      const { data, error } = await supabase.from('herramientas_catalogo')
        .update({ nombre: nombre?.trim(), precio_renta_diaria: Number(precio_renta_diaria) || 0, unidad: unidad?.trim() || 'pza' })
        .eq('id', id).select().single();
      if (error) return res.status(500).json({ error: 'Error al actualizar herramienta.' });
      return res.json({ herramienta: data });
    }
    if (method === 'DELETE') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { error } = await supabase.from('herramientas_catalogo').delete().eq('id', id);
      if (error) return res.status(500).json({ error: 'Error al eliminar herramienta.' });
      return res.json({ message: 'Herramienta eliminada.' });
    }
  }

  // ── Cotizaciones ──────────────────────────────────────────────────────────
  if (r === 'cotizaciones') {
    if (method === 'GET') {
      const { data, error } = await supabase
        .from('cotizaciones').select('*, clientes(nombre, empresa)').order('created_at', { ascending: false });
      if (error) return res.status(500).json({ error: 'Error al obtener cotizaciones.' });
      return res.json({ cotizaciones: data || [] });
    }
    if (method === 'POST') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { cliente_id, descripcion, articulos, herramientas, empleados, horas, dias, semanas, meses, porcentaje_tiempo, totales, total } = req.body;
      if (!cliente_id) return res.status(400).json({ error: 'El cliente es requerido.' });
      const { data: maxRow } = await supabase.from('cotizaciones').select('folio').order('id', { ascending: false }).limit(1).maybeSingle();
      const lastNum = maxRow?.folio ? parseInt(maxRow.folio.replace('COT-', ''), 10) || 0 : 0;
      const folio = `COT-${String(lastNum + 1).padStart(4, '0')}`;
      const { data, error } = await supabase.from('cotizaciones')
        .insert([{ folio, cliente_id, usuario_id: p.sub, descripcion: descripcion?.trim() || null, estado: 'pendiente', articulos: articulos || [], herramientas: herramientas || [], empleados: empleados || [], horas: Number(horas) || 0, dias: Number(dias) || 0, semanas: Number(semanas) || 0, meses: Number(meses) || 0, porcentaje_tiempo: Number(porcentaje_tiempo) || 0, totales: totales || {}, total: Number(total) || 0 }])
        .select('*, clientes(nombre, empresa)').single();
      if (error) { console.error('[COT POST ERROR]', JSON.stringify(error)); return res.status(500).json({ error: 'Error al crear cotización.', detail: error.message }); }
      return res.status(201).json({ cotizacion: data });
    }
    if (method === 'PATCH') {
      const fields = req.body;
      let update = { updated_at: new Date().toISOString() };
      if (p.nivel >= 2) {
        ['estado','cliente_id','descripcion','articulos','herramientas','empleados','horas','dias','semanas','meses','porcentaje_tiempo','totales','total']
          .forEach(k => { if (fields[k] !== undefined) update[k] = fields[k]; });
      } else {
        if (fields.estado === undefined) return res.status(403).json({ error: 'Solo puedes cambiar el estado.' });
        update.estado = fields.estado;
      }
      const { data, error } = await supabase.from('cotizaciones')
        .update(update).eq('id', id).select('*, clientes(nombre, empresa)').single();
      if (error) return res.status(500).json({ error: 'Error al actualizar cotización.' });
      return res.json({ cotizacion: data });
    }
    if (method === 'DELETE') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { error } = await supabase.from('cotizaciones').delete().eq('id', id);
      if (error) return res.status(500).json({ error: 'Error al eliminar cotización.' });
      return res.json({ message: 'Cotización eliminada.' });
    }
  }

  // ── Gantt proyectos ───────────────────────────────────────────────────────
  if (r === 'gantt-proyectos') {
    if (method === 'GET') {
      const { data, error } = await supabase.from('gantt_proyectos').select('*').order('created_at');
      if (error) return res.status(500).json({ error: 'Error al obtener proyectos.' });
      return res.json({ proyectos: data || [] });
    }
    if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
    if (method === 'POST') {
      const { nombre, descripcion, color } = req.body;
      const { data, error } = await supabase.from('gantt_proyectos')
        .insert([{ nombre: nombre?.trim(), descripcion: descripcion?.trim() || '', color: color || '#3b82f6' }]).select().single();
      if (error) return res.status(500).json({ error: 'Error al crear proyecto.' });
      return res.status(201).json({ proyecto: data });
    }
    if (method === 'PUT' && id) {
      const { nombre, descripcion, color } = req.body;
      const { data, error } = await supabase.from('gantt_proyectos')
        .update({ nombre: nombre?.trim(), descripcion: descripcion?.trim() || '', color: color || '#3b82f6' })
        .eq('id', id).select().single();
      if (error) return res.status(500).json({ error: 'Error al actualizar proyecto.' });
      return res.json({ proyecto: data });
    }
    if (method === 'DELETE' && id) {
      const { error } = await supabase.from('gantt_proyectos').delete().eq('id', id);
      if (error) return res.status(500).json({ error: 'Error al eliminar proyecto.' });
      return res.json({ message: 'Proyecto eliminado.' });
    }
  }

  // ── Gantt tareas ──────────────────────────────────────────────────────────
  if (r === 'gantt-tareas') {
    if (method === 'GET') {
      const proyId = req.query.proyecto_id;
      let q = supabase.from('gantt_tareas').select('*').order('orden').order('created_at');
      if (proyId) q = q.eq('proyecto_id', proyId);
      const { data, error } = await q;
      if (error) return res.status(500).json({ error: 'Error al obtener tareas.' });
      return res.json({ tareas: data || [] });
    }
    if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
    if (method === 'POST') {
      const { proyecto_id, nombre, responsable, fecha_inicio, fecha_fin, porcentaje, color, orden, descripcion, prioridad, area } = req.body;
      const { data, error } = await supabase.from('gantt_tareas')
        .insert([{ proyecto_id, nombre: nombre?.trim(), responsable: responsable?.trim() || '', fecha_inicio, fecha_fin, porcentaje: Number(porcentaje) || 0, color: color || '#3b82f6', orden: Number(orden) || 0, descripcion: descripcion?.trim() || '', prioridad: prioridad || 'media', area: area?.trim() || '' }])
        .select().single();
      if (error) return res.status(500).json({ error: 'Error al crear tarea.' });
      return res.status(201).json({ tarea: data });
    }
    if (method === 'PUT' && id) {
      const { nombre, responsable, fecha_inicio, fecha_fin, porcentaje, color, orden, descripcion, prioridad, area } = req.body;
      const { data, error } = await supabase.from('gantt_tareas')
        .update({ nombre: nombre?.trim(), responsable: responsable?.trim() || '', fecha_inicio, fecha_fin, porcentaje: Number(porcentaje) || 0, color: color || '#3b82f6', orden: Number(orden) || 0, descripcion: descripcion?.trim() || '', prioridad: prioridad || 'media', area: area?.trim() || '' })
        .eq('id', id).select().single();
      if (error) return res.status(500).json({ error: 'Error al actualizar tarea.' });
      return res.json({ tarea: data });
    }
    if (method === 'DELETE' && id) {
      const { error } = await supabase.from('gantt_tareas').delete().eq('id', id);
      if (error) return res.status(500).json({ error: 'Error al eliminar tarea.' });
      return res.json({ message: 'Tarea eliminada.' });
    }
  }

  // ── Etapas (CRUD admin) ───────────────────────────────────────────────────
  if (r === 'etapas') {
    if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
    if (method === 'POST') {
      const { value, label, color, bg, icon_name, orden } = req.body;
      if (!value?.trim() || !label?.trim()) return res.status(400).json({ error: 'value y label son requeridos.' });
      const { data, error } = await supabase.from('etapas_config')
        .insert([{ value: value.trim(), label: label.trim(), color: color || '#94a3b8', bg: bg || '#f1f5f9', icon_name: icon_name || 'Clock', orden: Number(orden) || 0 }])
        .select().single();
      if (error) return res.status(500).json({ error: error.code === '23505' ? 'Ya existe una etapa con ese identificador.' : 'Error al crear etapa.' });
      return res.status(201).json({ etapa: data });
    }
    if (method === 'PUT' && id) {
      const { label, color, bg, icon_name, orden } = req.body;
      if (!label?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
      const { data, error } = await supabase.from('etapas_config')
        .update({ label: label.trim(), color: color || '#94a3b8', bg: bg || '#f1f5f9', icon_name: icon_name || 'Clock', orden: Number(orden) || 0 })
        .eq('id', id).select().single();
      if (error) return res.status(500).json({ error: 'Error al actualizar etapa.' });
      return res.json({ etapa: data });
    }
    if (method === 'DELETE' && id) {
      const { data: etapa } = await supabase.from('etapas_config').select('value').eq('id', id).single();
      if (etapa) {
        const { count } = await supabase.from('trabajos').select('id', { count: 'exact', head: true }).eq('etapa_actual', etapa.value);
        if (count > 0) return res.status(409).json({ error: `No se puede eliminar: ${count} trabajo(s) están en esta etapa.` });
      }
      const { error } = await supabase.from('etapas_config').delete().eq('id', id);
      if (error) return res.status(500).json({ error: 'Error al eliminar etapa.' });
      return res.json({ message: 'Etapa eliminada.' });
    }
  }

  // ── Reportes de Puesta a Tierra ──────────────────────────────────────────
  if (r === 'reportes_puesta_tierra') {
    if (p.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

    if (method === 'GET') {
      const { data, error } = await supabase
        .from('reportes_puesta_tierra')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) return res.status(500).json({ error: 'Error al obtener reportes de puesta a tierra.' });
      return res.json({ reportes: data || [] });
    }

    if (method === 'POST') {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const fields = req.body;
      const { data, error } = await supabase.from('reportes_puesta_tierra')
        .insert([{
          usuario_id: p.sub,
          lugar_fecha: fields.lugar_fecha || null,
          empresa_cliente: fields.empresa_cliente || null,
          ubicacion_sitio: fields.ubicacion_sitio || null,
          fecha_medicion: fields.fecha_medicion || null,
          hora_ejecucion: fields.hora_ejecucion || null,
          tecnico_responsable: fields.tecnico_responsable || null,
          tipo_sistema: fields.tipo_sistema || null,
          uso_sistema: fields.uso_sistema || null,
          estado_clima: fields.estado_clima || null,
          humedad_suelo: fields.humedad_suelo || null,
          tipo_terreno: fields.tipo_terreno || null,
          instrumento_marca_modelo: fields.instrumento_marca_modelo || null,
          instrumento_serie: fields.instrumento_serie || null,
          instrumento_calibracion: fields.instrumento_calibracion || null,
          instrumento_metodo: fields.instrumento_metodo || null,
          distancia_z: fields.distancia_z || null,
          dist_52_y: fields.dist_52_y || null,
          res_52: fields.res_52 || null,
          dist_62_y: fields.dist_62_y || null,
          res_62: fields.res_62 || null,
          dist_72_y: fields.dist_72_y || null,
          res_72: fields.res_72 || null,
          resistencia_final_registrada: fields.resistencia_final_registrada || null,
          variacion_terreno: fields.variacion_terreno || null,
          terreno_estado: fields.terreno_estado || null,
          limite_solicitado: fields.limite_solicitado || null,
          conformidad_final: fields.conformidad_final || null,
          observaciones: fields.observaciones || null,
          nombre_firma_tecnico: fields.nombre_firma_tecnico || 'ING. JUAN ERASMO CUAYA GRANADOS',
          nombre_firma_aprobador: fields.nombre_firma_aprobador || 'Representante de la Empresa / Cliente'
        }])
        .select().single();
      if (error) return res.status(500).json({ error: 'Error al crear reporte de puesta a tierra.' });
      return res.status(201).json({ reporte: data });
    }

    if (method === 'PUT' && id) {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const fields = req.body;
      const update = { updated_at: new Date().toISOString() };
      [
        'lugar_fecha', 'empresa_cliente', 'ubicacion_sitio', 'fecha_medicion', 'hora_ejecucion',
        'tecnico_responsable', 'tipo_sistema', 'uso_sistema', 'estado_clima', 'humedad_suelo',
        'tipo_terreno', 'instrumento_marca_modelo', 'instrumento_serie', 'instrumento_calibracion',
        'instrumento_metodo', 'distancia_z', 'dist_52_y', 'res_52', 'dist_62_y', 'res_62',
        'dist_72_y', 'res_72', 'resistencia_final_registrada', 'variacion_terreno', 'terreno_estado',
        'limite_solicitado', 'conformidad_final', 'observaciones', 'nombre_firma_tecnico', 'nombre_firma_aprobador'
      ].forEach(k => { if (fields[k] !== undefined) update[k] = fields[k]; });

      const { data, error } = await supabase.from('reportes_puesta_tierra')
        .update(update).eq('id', id).select().single();
      if (error) return res.status(500).json({ error: 'Error al actualizar reporte de puesta a tierra.' });
      return res.json({ reporte: data });
    }

    if (method === 'DELETE' && id) {
      if (p.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
      const { error } = await supabase.from('reportes_puesta_tierra').delete().eq('id', id);
      if (error) return res.status(500).json({ error: 'Error al eliminar reporte de puesta a tierra.' });
      return res.json({ message: 'Reporte de puesta a tierra eliminado.' });
    }
  }

  return res.status(400).json({ error: 'Recurso no válido.' });
});

// ── /api/inventario (Sistema de Inventario & Trazabilidad Supabase) ───────────
app.all('/api/inventario', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });

  const { sub: userId, nivel } = payload;
  const resource = req.query.r || 'all';
  const id       = req.query.id;

  // ── GET /api/inventario ──────────────────────────────────────────────────
  if (req.method === 'GET') {
    if (nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

    try {
      if (resource === 'all') {
        const [resArt, resUb, resMov, resCat] = await Promise.all([
          supabase.from('articulos').select('*').order('created_at', { ascending: false }),
          supabase.from('ubicaciones').select('*').order('nombre', { ascending: true }),
          supabase.from('movimientos_inventario').select('*').order('fecha_movimiento', { ascending: false }),
          supabase.from('categorias_inventario').select('*').order('nombre', { ascending: true }),
        ]);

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

  // ── POST /api/inventario ─────────────────────────────────────────────────
  if (req.method === 'POST') {
    if (nivel < 1) return res.status(403).json({ error: 'Sin permiso de escritura.' });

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

  // ── PUT /api/inventario ──────────────────────────────────────────────────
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

  // ── DELETE /api/inventario ───────────────────────────────────────────────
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
});

// ── GET/POST /api/clientes ────────────────────────────────────────────────────
app.get('/api/clientes', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
  const { data, error } = await supabase.from('clientes').select('*').order('nombre', { ascending: true });
  if (error) return res.status(500).json({ error: 'Error al obtener clientes.' });
  return res.json({ clientes: data || [] });
});

app.post('/api/clientes', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { nombre, empresa, correo, telefono } = req.body;
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
  const { data, error } = await supabase.from('clientes')
    .insert([{ nombre: nombre.trim(), empresa: empresa?.trim() || null, correo: correo?.trim() || null, telefono: telefono?.trim() || null }])
    .select().single();
  if (error) return res.status(500).json({ error: 'Error al crear cliente.' });
  return res.status(201).json({ cliente: data });
});

app.put('/api/clientes/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { nombre, empresa, correo, telefono } = req.body;
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
  const { data, error } = await supabase.from('clientes')
    .update({ nombre: nombre.trim(), empresa: empresa?.trim() || null, correo: correo?.trim() || null, telefono: telefono?.trim() || null })
    .eq('id', req.params.id).select().single();
  if (error) return res.status(500).json({ error: 'Error al actualizar cliente.' });
  return res.json({ cliente: data });
});

app.delete('/api/clientes/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { error } = await supabase.from('clientes').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: 'Error al eliminar cliente.' });
  return res.json({ message: 'Cliente eliminado.' });
});

// ── GET/POST /api/articulos ───────────────────────────────────────────────────
app.get('/api/articulos', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
  const { data, error } = await supabase.from('articulos_catalogo').select('*').order('nombre', { ascending: true });
  if (error) return res.status(500).json({ error: 'Error al obtener artículos.' });
  return res.json({ articulos: data || [] });
});

app.post('/api/articulos', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { nombre, precio, unidad, codigo, tabla_origen } = req.body;
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
  const { data, error } = await supabase.from('articulos_catalogo')
    .insert([{ codigo: codigo?.trim() || null, nombre: nombre.trim(), precio: Number(precio) || 0, unidad: unidad?.trim() || 'pza', tabla_origen: tabla_origen || 'articulos_catalogo' }])
    .select().single();
  if (error) return res.status(500).json({ error: 'Error al crear artículo.' });
  return res.status(201).json({ articulo: data });
});

app.put('/api/articulos/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { nombre, precio, unidad, codigo, tabla_origen } = req.body;
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
  const { data, error } = await supabase.from('articulos_catalogo')
    .update({ codigo: codigo?.trim() || null, nombre: nombre.trim(), precio: Number(precio) || 0, unidad: unidad?.trim() || 'pza', tabla_origen: tabla_origen || 'articulos_catalogo' })
    .eq('id', req.params.id).select().single();
  if (error) return res.status(500).json({ error: 'Error al actualizar artículo.' });
  return res.json({ articulo: data });
});

app.delete('/api/articulos/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { error } = await supabase.from('articulos_catalogo').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: 'Error al eliminar artículo.' });
  return res.json({ message: 'Artículo eliminado.' });
});

// ── GET/POST /api/herramientas ────────────────────────────────────────────────
app.get('/api/herramientas', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
  const { data, error } = await supabase.from('herramientas_catalogo').select('*').order('nombre', { ascending: true });
  if (error) return res.status(500).json({ error: 'Error al obtener herramientas.' });
  return res.json({ herramientas: data || [] });
});

app.post('/api/herramientas', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { nombre, precio_renta_diaria, unidad } = req.body;
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
  const { data, error } = await supabase.from('herramientas_catalogo')
    .insert([{ nombre: nombre.trim(), precio_renta_diaria: Number(precio_renta_diaria) || 0, unidad: unidad?.trim() || 'pza' }])
    .select().single();
  if (error) return res.status(500).json({ error: 'Error al crear herramienta.' });
  return res.status(201).json({ herramienta: data });
});

app.put('/api/herramientas/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { nombre, precio_renta_diaria, unidad } = req.body;
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es requerido.' });
  const { data, error } = await supabase.from('herramientas_catalogo')
    .update({ nombre: nombre.trim(), precio_renta_diaria: Number(precio_renta_diaria) || 0, unidad: unidad?.trim() || 'pza' })
    .eq('id', req.params.id).select().single();
  if (error) return res.status(500).json({ error: 'Error al actualizar herramienta.' });
  return res.json({ herramienta: data });
});

app.delete('/api/herramientas/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { error } = await supabase.from('herramientas_catalogo').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: 'Error al eliminar herramienta.' });
  return res.json({ message: 'Herramienta eliminada.' });
});

// ── GET/POST /api/cotizaciones ────────────────────────────────────────────────
app.get('/api/cotizaciones', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
  const { data, error } = await supabase
    .from('cotizaciones')
    .select('*, clientes(nombre, empresa)')
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: 'Error al obtener cotizaciones.' });
  return res.json({ cotizaciones: data || [] });
});

app.post('/api/cotizaciones', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { cliente_id, descripcion, articulos, herramientas, empleados, horas, dias, semanas, meses, porcentaje_tiempo, totales, total } = req.body;
  if (!cliente_id) return res.status(400).json({ error: 'El cliente es requerido.' });
  const { data, error } = await supabase.from('cotizaciones')
    .insert([{
      cliente_id, usuario_id: payload.sub,
      descripcion: descripcion?.trim() || null, estado: 'pendiente',
      articulos: articulos || [], herramientas: herramientas || [], empleados: empleados || [],
      horas: Number(horas) || 0, dias: Number(dias) || 0, semanas: Number(semanas) || 0, meses: Number(meses) || 0,
      porcentaje_tiempo: Number(porcentaje_tiempo) || 0,
      totales: totales || {}, total: Number(total) || 0,
    }])
    .select('*, clientes(nombre, empresa)').single();
  if (error) return res.status(500).json({ error: 'Error al crear cotización.' });
  return res.status(201).json({ cotizacion: data });
});

app.patch('/api/cotizaciones/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
  const fields = req.body;
  let update = { updated_at: new Date().toISOString() };
  if (payload.nivel >= 2) {
    ['estado','cliente_id','descripcion','articulos','herramientas','empleados','horas','dias','semanas','meses','porcentaje_tiempo','totales','total']
      .forEach(k => { if (fields[k] !== undefined) update[k] = fields[k]; });
  } else {
    if (fields.estado === undefined) return res.status(403).json({ error: 'Solo puedes cambiar el estado.' });
    update.estado = fields.estado;
  }
  const { data, error } = await supabase.from('cotizaciones')
    .update(update).eq('id', req.params.id).select('*, clientes(nombre, empresa)').single();
  if (error) return res.status(500).json({ error: 'Error al actualizar cotización.' });
  return res.json({ cotizacion: data });
});

app.delete('/api/cotizaciones/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
  const { error } = await supabase.from('cotizaciones').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: 'Error al eliminar cotización.' });
  return res.json({ message: 'Cotización eliminada.' });
});

// ── Trabajos ──────────────────────────────────────────────────────────────────
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function genCodigo() {
  let c = 'ECG-';
  for (let i = 0; i < 6; i++) c += CHARS[Math.floor(Math.random() * CHARS.length)];
  return c;
}

app.get('/api/trabajos', async (req, res) => {
  // Búsqueda pública por código (sin auth)
  if (req.query.codigo) {
    const codigo = req.query.codigo.toUpperCase();
    const { data, error } = await supabase
      .from('trabajos')
      .select('codigo, folio, cliente, descripcion, etapa_actual, created_at, updated_at, trabajo_actualizaciones(etapa, descripcion, inconveniente, created_at)')
      .eq('codigo', codigo)
      .single();
    if (error || !data) return res.status(404).json({ error: 'No se encontró un trabajo con ese código.' });
    return res.json({ trabajo: data });
  }
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
  const { data, error } = await supabase
    .from('trabajos')
    .select('*, trabajo_actualizaciones(*)')
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: 'Error al obtener trabajos.' });
  return res.json({ trabajos: data || [] });
});

app.post('/api/trabajos', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

  const { cotizacion_id, folio, cliente, descripcion } = req.body;
  if (!cotizacion_id || !cliente)
    return res.status(400).json({ error: 'cotizacion_id y cliente son requeridos.' });

  const { data: existing } = await supabase
    .from('trabajos').select('id, codigo').eq('cotizacion_id', String(cotizacion_id)).maybeSingle();
  if (existing)
    return res.status(409).json({ error: 'Ya existe un trabajo para esta cotización.', trabajo: existing });

  let codigo, attempts = 0;
  do {
    codigo = genCodigo();
    const { data: conflict } = await supabase.from('trabajos').select('id').eq('codigo', codigo).maybeSingle();
    if (!conflict) break;
  } while (++attempts < 10);

  const { data: trabajo, error } = await supabase.from('trabajos')
    .insert([{ codigo, cotizacion_id: String(cotizacion_id), folio: folio || '', cliente, descripcion: descripcion || '', etapa_actual: 'recibido' }])
    .select().single();
  if (error) return res.status(500).json({ error: 'Error al crear trabajo.' });

  await supabase.from('trabajo_actualizaciones').insert([{
    trabajo_id: trabajo.id,
    etapa: 'recibido',
    descripcion: 'Trabajo creado a partir de cotización aprobada.',
    usuario_nombre: 'Sistema',
  }]);

  return res.status(201).json({ trabajo });
});

app.get('/api/trabajos/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });
  const { data, error } = await supabase
    .from('trabajos').select('*, trabajo_actualizaciones(*)').eq('id', req.params.id).single();
  if (error) return res.status(404).json({ error: 'Trabajo no encontrado.' });
  return res.json({ trabajo: data });
});

app.patch('/api/trabajos/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

  const { etapa, descripcion, inconveniente, usuario_nombre } = req.body;
  if (!etapa) return res.status(400).json({ error: 'La etapa es requerida.' });

  const { data: trabajo, error: e1 } = await supabase
    .from('trabajos').update({ etapa_actual: etapa, updated_at: new Date().toISOString() })
    .eq('id', req.params.id).select().single();
  if (e1) return res.status(500).json({ error: 'Error al actualizar trabajo.' });

  const { error: e2 } = await supabase.from('trabajo_actualizaciones').insert([{
    trabajo_id: req.params.id, etapa,
    descripcion: descripcion || null,
    inconveniente: inconveniente || null,
    usuario_nombre: usuario_nombre || 'Admin',
  }]);
  if (e2) console.warn('Error al insertar actualizacion:', e2);

  return res.json({ trabajo });
});

// ── Encuestas de Satisfacción ─────────────────────────────────────────────────
const ENC_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function genCodigoEncuesta() {
  let c = 'ENC-';
  for (let i = 0; i < 6; i++) c += ENC_CHARS[Math.floor(Math.random() * ENC_CHARS.length)];
  return c;
}

// GET /api/encuesta/preguntas        -> activas (público)
// GET /api/encuesta/preguntas?all=1  -> todas (admin)
app.get('/api/encuesta/preguntas', async (req, res) => {
  if (req.query.all === '1') {
    const payload = verifyToken(req);
    if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
    if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });
    const { data, error } = await supabase
      .from('encuesta_preguntas').select('*').order('orden').order('created_at');
    if (error) return res.status(500).json({ error: 'Error al obtener preguntas.' });
    return res.json({ preguntas: data || [] });
  }
  // Público
  const { data, error } = await supabase
    .from('encuesta_preguntas').select('*').eq('activa', true).order('orden').order('created_at');
  if (error) return res.status(500).json({ error: 'Error al obtener preguntas.' });
  return res.json({ preguntas: data || [] });
});

// POST /api/encuesta/preguntas — admin (nivel >= 2)
app.post('/api/encuesta/preguntas', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });

  const { texto, tipo, opciones, orden } = req.body;
  if (!texto?.trim()) return res.status(400).json({ error: 'El texto es requerido.' });
  if (!['abierta', 'multiple'].includes(tipo)) return res.status(400).json({ error: 'Tipo inválido. Use "abierta" o "multiple".' });
  if (tipo === 'multiple' && (!Array.isArray(opciones) || opciones.filter(o => o?.trim()).length < 2))
    return res.status(400).json({ error: 'Las preguntas de opción múltiple requieren al menos 2 opciones.' });

  const { data, error } = await supabase.from('encuesta_preguntas')
    .insert([{ texto: texto.trim(), tipo, opciones: (opciones || []).map(o => o.trim()).filter(Boolean), orden: Number(orden) || 0, activa: true }])
    .select().single();
  if (error) return res.status(500).json({ error: 'Error al crear pregunta.' });
  return res.status(201).json({ pregunta: data });
});

// PUT /api/encuesta/preguntas/:id — admin (nivel >= 2)
app.put('/api/encuesta/preguntas/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });

  const { texto, tipo, opciones, orden, activa } = req.body;
  if (!texto?.trim()) return res.status(400).json({ error: 'El texto es requerido.' });

  const { data, error } = await supabase.from('encuesta_preguntas')
    .update({ texto: texto.trim(), tipo, opciones: (opciones || []).map(o => o?.trim()).filter(Boolean), orden: Number(orden) || 0, activa: activa ?? true })
    .eq('id', req.params.id).select().single();
  if (error) return res.status(500).json({ error: 'Error al actualizar pregunta.' });
  return res.json({ pregunta: data });
});

// DELETE /api/encuesta/preguntas/:id — admin (nivel >= 2)
app.delete('/api/encuesta/preguntas/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });

  const { error } = await supabase.from('encuesta_preguntas').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: 'Error al eliminar pregunta.' });
  return res.json({ message: 'Pregunta eliminada.' });
});

// GET /api/encuesta/codigos — trabajador+ (nivel >= 1)
app.get('/api/encuesta/codigos', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso.' });

  const { data, error } = await supabase
    .from('encuesta_codigos').select('*').order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: 'Error al obtener códigos.' });
  return res.json({ codigos: data || [] });
});

// POST /api/encuesta/codigos — trabajador+ (nivel >= 1)
app.post('/api/encuesta/codigos', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 1) return res.status(403).json({ error: 'Sin permiso. Se requiere nivel trabajador o superior.' });

  const { cliente, descripcion } = req.body;
  if (!cliente?.trim()) return res.status(400).json({ error: 'El nombre del cliente es requerido.' });

  const { data: userRow } = await supabase.from('Usuarios').select('"Nombre Completo"').eq('id', payload.sub).single();
  const rawName = userRow?.['Nombre Completo'];
  const generadoPor = Array.isArray(rawName) ? rawName[0] : rawName || 'Staff';

  let codigo, attempts = 0;
  do {
    codigo = genCodigoEncuesta();
    const { data: conflict } = await supabase.from('encuesta_codigos').select('id').eq('codigo', codigo).maybeSingle();
    if (!conflict) break;
  } while (++attempts < 10);

  const { data, error } = await supabase.from('encuesta_codigos')
    .insert([{ codigo, cliente: cliente.trim(), descripcion: descripcion?.trim() || null, generado_por: generadoPor, generado_por_id: payload.sub, usado: false }])
    .select().single();
  if (error) return res.status(500).json({ error: 'Error al generar código.' });
  return res.status(201).json({ codigo: data });
});

// DELETE /api/encuesta/codigos/:id — admin (nivel >= 2)
app.delete('/api/encuesta/codigos/:id', async (req, res) => {
  const payload = verifyToken(req);
  if (!payload) return res.status(401).json({ error: 'Token inválido o expirado.' });
  if (payload.nivel < 2) return res.status(403).json({ error: 'Se requiere admin.' });

  const { error } = await supabase.from('encuesta_codigos').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: 'Error al eliminar código.' });
  return res.json({ message: 'Código eliminado.' });
});

// POST /api/encuesta/validar — público, valida código y devuelve preguntas activas
app.post('/api/encuesta/validar', async (req, res) => {
  const codigo = req.body.codigo?.trim().toUpperCase();
  if (!codigo) return res.status(400).json({ error: 'Código requerido.' });

  const { data: codigoData, error } = await supabase
    .from('encuesta_codigos').select('*').eq('codigo', codigo).maybeSingle();
  if (error || !codigoData) return res.status(404).json({ error: 'Código no válido o no encontrado.' });
  if (codigoData.usado) return res.status(409).json({ error: 'Este código ya fue utilizado. Cada código es de un solo uso.' });

  const { data: preguntas } = await supabase
    .from('encuesta_preguntas').select('*').eq('activa', true).order('orden').order('created_at');

  return res.json({ valido: true, codigo: codigoData, preguntas: preguntas || [] });
});

// POST /api/encuesta/publico — público, crea un código temporal para público general y devuelve preguntas
app.post('/api/encuesta/publico', async (req, res) => {
  let codigo, attempts = 0;
  do {
    let c = 'PUB-';
    for (let i = 0; i < 6; i++) c += ENC_CHARS[Math.floor(Math.random() * ENC_CHARS.length)];
    codigo = c;
    const { data: conflict } = await supabase.from('encuesta_codigos').select('id').eq('codigo', codigo).maybeSingle();
    if (!conflict) break;
  } while (++attempts < 10);

  const { data: codigoData, error: insError } = await supabase
    .from('encuesta_codigos')
    .insert([{
      codigo,
      cliente: 'Público General',
      descripcion: 'Encuesta completada de forma pública (no cliente)',
      generado_por: 'Sistema',
      generado_por_id: null,
      usado: false
    }])
    .select().single();

  if (insError) return res.status(500).json({ error: 'Error al iniciar encuesta pública: ' + insError.message });

  const { data: preguntas, error: qError } = await supabase
    .from('encuesta_preguntas').select('*').eq('activa', true).order('orden').order('created_at');

  if (qError) return res.status(500).json({ error: 'Error al obtener preguntas: ' + qError.message });

  return res.json({ valido: true, codigo: codigoData, preguntas: preguntas || [] });
});

// POST /api/encuesta/responder — público, envía respuestas y marca código como usado
app.post('/api/encuesta/responder', async (req, res) => {
  const { codigo_id, respuestas } = req.body;
  if (!codigo_id || !Array.isArray(respuestas) || respuestas.length === 0)
    return res.status(400).json({ error: 'codigo_id y respuestas son requeridos.' });

  const { data: codigoData } = await supabase
    .from('encuesta_codigos').select('id, usado').eq('id', codigo_id).maybeSingle();
  if (!codigoData) return res.status(404).json({ error: 'Código no encontrado.' });
  if (codigoData.usado) return res.status(409).json({ error: 'Este código ya fue utilizado.' });

  const rows = respuestas.map(r => ({
    codigo_id,
    pregunta_id: r.pregunta_id,
    respuesta_texto:  r.respuesta_texto  || null,
    respuesta_opcion: r.respuesta_opcion || null,
  }));

  const { error: insError } = await supabase.from('encuesta_respuestas').insert(rows);
  if (insError) return res.status(500).json({ error: 'Error al guardar respuestas.' });

  await supabase.from('encuesta_codigos').update({ usado: true }).eq('id', codigo_id);
  return res.json({ message: 'Respuestas guardadas correctamente. ¡Gracias por tu opinión!' });
});

// GET /api/encuesta/estadisticas — público
app.get('/api/encuesta/estadisticas', async (_req, res) => {
  const [codigosRes, preguntasRes, respuestasRes] = await Promise.all([
    supabase.from('encuesta_codigos').select('id, usado, cliente, created_at'),
    supabase.from('encuesta_preguntas').select('id, texto, tipo, opciones').eq('activa', true).order('orden'),
    supabase.from('encuesta_respuestas').select('pregunta_id, respuesta_texto, respuesta_opcion, created_at'),
  ]);

  const codigos    = codigosRes.data   || [];
  const preguntas  = preguntasRes.data || [];
  const respuestas = respuestasRes.data || [];

  const total_codigos     = codigos.length;
  const total_completados = codigos.filter(c => c.usado).length;

  const stats_por_pregunta = preguntas.map(p => {
    const resps = respuestas.filter(r => r.pregunta_id === p.id);
    if (p.tipo === 'multiple') {
      const conteo = {};
      resps.forEach(r => { if (r.respuesta_opcion) conteo[r.respuesta_opcion] = (conteo[r.respuesta_opcion] || 0) + 1; });
      return { pregunta_id: p.id, texto: p.texto, tipo: p.tipo, opciones: p.opciones, total: resps.length, conteo };
    }
    return {
      pregunta_id: p.id, texto: p.texto, tipo: p.tipo, total: resps.length,
      comentarios: resps.map(r => r.respuesta_texto).filter(Boolean).slice(0, 30),
    };
  });

  return res.json({ total_codigos, total_completados, stats_por_pregunta });
});

// ── Inventario & Trazabilidad API ─────────────────────────────────────────────
const inventarioHandler = require('../api/inventario');
app.all('/api/inventario', (req, res) => inventarioHandler(req, res));

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`ECG Backend corriendo en http://localhost:${PORT}`));
