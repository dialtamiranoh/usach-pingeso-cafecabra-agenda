import { Hono } from 'hono';
import type { AppBindings } from '../config/bindings';
import { getAdminSession } from './admin';
import { createDb } from '../db';
import { listarNotificaciones, marcarLeidas } from '../services/notificaciones';

// Centro de notificaciones del panel (campanita). Persistido, para mostrar al admin lo
// ocurrido mientras no tenía la sesión abierta.
export const notificacionRoutes = new Hono<{ Bindings: AppBindings }>();

notificacionRoutes.use('/admin/notificaciones*', async (c, next) => {
  const session = await getAdminSession(c.env, c.req.raw.headers);
  if (!session) return c.json({ error: 'Debes iniciar sesión como administrador.' }, 401);
  const active = await c.env.cafe_cabra_agenda_db.prepare('SELECT activo FROM user WHERE id=?').bind(session.user.id).first<{ activo: number }>();
  if (!active?.activo) return c.json({ error: 'Cuenta inactiva.' }, 401);
  await next();
});

notificacionRoutes.get('/admin/notificaciones', async c =>
  c.json(await listarNotificaciones(createDb(c.env.cafe_cabra_agenda_db))));

notificacionRoutes.post('/admin/notificaciones/marcar-leidas', async c => {
  await marcarLeidas(createDb(c.env.cafe_cabra_agenda_db));
  return c.json({ ok: true });
});