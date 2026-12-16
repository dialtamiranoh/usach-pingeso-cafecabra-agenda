import { Hono } from 'hono';
import { receivePaymentEmail } from './integrations/email/payments';
import { createAuth } from './auth';
import { dentroDeLimite } from './utils/rate-limit';
import { checkHealth } from './routes/health';
import type { AppBindings } from './config/bindings';
import { catalogRoutes } from './routes/catalog';
import { enrollmentRoutes } from './routes/enrollments';
import { expireReservations } from './jobs/expire';
import { adminRoutes } from './routes/admin';
import { adminEnrollmentRoutes } from './routes/admin-enrollments';
import { pagosAdminRoutes } from './routes/pagos-admin';
export { AgendaHub } from './realtime/AgendaHub';
import { mantenedorRoutes } from './routes/mantenedores';
import { eventoAdminRoutes } from './routes/eventos-admin';
import { imageLibraryRoutes } from './routes/image-library';
import { notificacionRoutes } from './routes/notificaciones';
import { conciliarPagos } from './services/conciliacion';
import { certificadoAdminRoutes } from './routes/certificados-admin';
import { certificadoPublicoRoutes } from './routes/certificados-publico';
import { emitirCertificados } from './jobs/emitir-certificados';
import { cerrarEventosFinalizados } from './jobs/cerrar-eventos';


// Acepta un redirectTo solo si su origen está entre los de confianza (BETTER_AUTH_URL y
// BETTER_AUTH_TRUSTED_ORIGINS). Devuelve '' ante cualquier URL ajena o malformada, de modo que
// el flujo de recuperación caiga en el destino por defecto en vez de a un sitio de phishing.
function origenConfiable(env: AppBindings, redirectTo: string): string {
  if (!redirectTo) return '';
  const permitidos = [env.BETTER_AUTH_URL, ...env.BETTER_AUTH_TRUSTED_ORIGINS.split(',')]
    .map(valor => valor.trim()).filter(Boolean);
  try {
    const destino = new URL(redirectTo, permitidos[0]);
    return permitidos.some(permitido => {
      try { return new URL(permitido).origin === destino.origin; } catch { return false; }
    }) ? destino.toString() : '';
  } catch { return ''; }
}

const app = new Hono<{ Bindings: AppBindings }>();
app.route('/api', catalogRoutes);
app.route('/api', enrollmentRoutes);
app.route('/api', adminRoutes);
app.route('/api', mantenedorRoutes);
app.route('/api', adminEnrollmentRoutes);
app.route('/api', pagosAdminRoutes);
app.route('/api', eventoAdminRoutes);
app.route('/api', imageLibraryRoutes);
app.route('/api', notificacionRoutes);
app.route('/api', certificadoAdminRoutes);
app.route('/api', certificadoPublicoRoutes);

app.get('/api/health', async c => {
  const body = await checkHealth(c.env);
  return c.json(body, body.status === 'ok' ? 200 : 503);
});

app.on(['GET', 'POST'], '/api/auth/*', async c => {
  if (!c.env.BETTER_AUTH_SECRET) return c.json({ error: 'Autenticación no configurada' }, 503);
  return createAuth(c.env).handler(c.req.raw);
});

// Recuperación de contraseña tolerante al correo: el admin puede escribir su correo de login o el
// "Correo del administrador" configurado; ambos se resuelven al usuario de login antes de disparar
// el reset de Better Auth. Responde siempre ok para no revelar si un correo existe.
app.post('/api/admin/recuperar', async c => {
  if (!c.env.BETTER_AUTH_SECRET) return c.json({ error: 'Autenticación no configurada' }, 503);
  // Límite por IP: la respuesta es siempre ok (no revela si el correo existe), así que ante abuso
  // simplemente dejamos de disparar correos de recuperación sin delatar nada.
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  if (!(await dentroDeLimite(c.env.cafe_cabra_agenda_db, `recuperar:${ip}`, 5, 60_000))) return c.json({ ok: true });
  let body: { email?: unknown; redirectTo?: unknown };
  try { body = await c.req.json(); } catch { return c.json({ ok: true }); }
  const correo = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  // El redirectTo viene del cliente y termina en el enlace del correo de recuperación: solo se
  // acepta si apunta a un origen de confianza, para que no se pueda usar para phishing (open redirect).
  const redirectTo = origenConfiable(c.env, typeof body.redirectTo === 'string' ? body.redirectTo : '');
  if (correo) {
    const db = c.env.cafe_cabra_agenda_db;
    let loginEmail: string | null = null;
    const byLogin = await db.prepare('SELECT email FROM user WHERE lower(email)=? LIMIT 1').bind(correo).first<{ email: string }>();
    if (byLogin) loginEmail = byLogin.email;
    else {
      const adminCfg = (await db.prepare("SELECT valor FROM configuracion WHERE clave='notificaciones:admin_email'").first<{ valor: string | null }>())?.valor?.trim().toLowerCase();
      if (adminCfg && correo === adminCfg) {
        const admin = await db.prepare('SELECT email FROM user WHERE activo=1 ORDER BY id LIMIT 1').first<{ email: string }>();
        loginEmail = admin?.email ?? null;
      }
    }
    if (loginEmail) {
      const base = c.env.BETTER_AUTH_URL.replace(/\/$/, '');
      const req = new Request(`${base}/api/auth/request-password-reset`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, redirectTo }),
      });
      await createAuth(c.env).handler(req);
    }
  }
  return c.json({ ok: true });
});
app.post('/api/email/pagos', async c => {
  if (!c.env.RESEND_API_KEY) return c.json({error:'Servicio de correo no configurado'},503);
  // Solo el Worker puente, que conoce el token compartido, puede postear aquí.
  if (!c.env.PAGOS_WEBHOOK_TOKEN || c.req.header('X-Pagos-Token') !== c.env.PAGOS_WEBHOOK_TOKEN) {
    return c.json({ error: 'No autorizado' }, 401);
  }
  return receivePaymentEmail(c.req.raw,c.env);
});

// Tiempo real: el panel abre un WebSocket aquí. Requiere sesión de administrador; se reenvía
// la conexión al Durable Object (hub Pub/Sub).
app.get('/api/realtime', async c => {
  if (c.req.header('Upgrade') !== 'websocket') return c.json({ error: 'Se espera una conexión WebSocket' }, 426);
  const sesion = await createAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (!sesion) return c.json({ error: 'No autorizado' }, 401);
  const id = c.env.AGENDA_HUB.idFromName('agenda');
  return c.env.AGENDA_HUB.get(id).fetch(c.req.raw);
});

app.notFound(c => c.json({error:'Ruta no encontrada'},404));
// Registra el detalle del error del lado del servidor, pero nunca lo devuelve al cliente: el mensaje
// interno (errores de SQL, lógica, rutas) podría filtrar información útil para un atacante.
app.onError((error, c) => { console.error('Error de API', error); return c.json({ error: 'Error interno. Intenta nuevamente.' }, 500); });

// Cron Trigger (RF-11): expira reservas impagas vencidas y libera el cupo.
export default {
  fetch: (request: Request, env: AppBindings, ctx: ExecutionContext) => app.fetch(request, env, ctx),
  async scheduled(_controller: ScheduledController, env: AppBindings, ctx: ExecutionContext) {
    ctx.waitUntil(expireReservations(env).catch(error => console.error('Error en cron de expiración', error)));
    ctx.waitUntil(conciliarPagos(env).catch(error => console.error('Error en cron de conciliación', error)));
    ctx.waitUntil(emitirCertificados(env).catch(error => console.error('Error en cron de certificados', error)));
    ctx.waitUntil(cerrarEventosFinalizados(env).catch(error => console.error('Error en cron de cierre de eventos', error)));
  },
};
