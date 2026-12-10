import { Hono } from 'hono';
import type { AppBindings } from '../config/bindings';
import { getAdminSession } from './admin';

export const pagosAdminRoutes = new Hono<{ Bindings: AppBindings; Variables: { adminId: string } }>();

pagosAdminRoutes.use('/admin/pagos*', async (c, next) => {
  const session = await getAdminSession(c.env, c.req.raw.headers);
  if (!session) return c.json({ error: 'Debes iniciar sesión como administrador.' }, 401);
  const active = await c.env.cafe_cabra_agenda_db.prepare('SELECT activo FROM user WHERE id=?').bind(session.user.id).first<{ activo: number }>();
  if (!active?.activo) return c.json({ error: 'Cuenta inactiva.' }, 401);
  c.set('adminId', session.user.id);
  await next();
});

// Bitácora global de comprobantes recibidos en pagos@cafecabra.cl: pendientes, conciliados
// y los "sin asociar" (pendientes que no calzaron con ninguna reserva). Une la reserva cuando existe.
pagosAdminRoutes.get('/admin/pagos', async c => {
  const estado = c.req.query('estado');
  const filtros: string[] = [];
  const valores: unknown[] = [];
  if (estado === 'PENDIENTE' || estado === 'CONCILIADO') { filtros.push('p.estado = ?'); valores.push(estado); }
  if (estado === 'HUERFANO') filtros.push("p.estado='PENDIENTE' AND p.reserva_id IS NULL");
  const where = filtros.length ? `WHERE ${filtros.join(' AND ')}` : '';

  const { results } = await c.env.cafe_cabra_agenda_db.prepare(`
    SELECT p.id, p.estado, p.monto, p.banco_origen AS bancoOrigen, p.cuenta_origen AS cuentaOrigen,
      p.cuenta_destino AS cuentaDestino, p.transaccion, p.remitente, p.asunto, p.recibido_en AS recibidoEn,
      (p.comprobante_key IS NOT NULL) AS tieneComprobante, p.reserva_id AS reservaId,
      r.codigo AS reservaCodigo, r.reservado_para_nombre AS reservaAttendee, e.nombre AS reservaEvento
    FROM notificaciones_pago p
    LEFT JOIN reservas r ON r.id = p.reserva_id
    LEFT JOIN eventos e ON e.id = r.evento_id
    ${where}
    ORDER BY p.recibido_en DESC LIMIT 100
  `).bind(...valores).all<{
    id: number; estado: 'PENDIENTE' | 'CONCILIADO'; monto: number | null; bancoOrigen: string | null;
    cuentaOrigen: string | null; cuentaDestino: string | null; transaccion: string | null; remitente: string | null;
    asunto: string | null; recibidoEn: number; tieneComprobante: number; reservaId: number | null;
    reservaCodigo: string | null; reservaAttendee: string | null; reservaEvento: string | null;
  }>();

  const items = (results ?? []).map(p => ({
    id: p.id, estado: p.estado, monto: p.monto, bancoOrigen: p.bancoOrigen, cuentaOrigen: p.cuentaOrigen,
    cuentaDestino: p.cuentaDestino, transaccion: p.transaccion, remitente: p.remitente, asunto: p.asunto,
    recibidoEn: p.recibidoEn, reservaId: p.reservaId, reservaCodigo: p.reservaCodigo,
    reservaAttendee: p.reservaAttendee, reservaEvento: p.reservaEvento,
    comprobanteUrl: p.tieneComprobante ? `/api/admin/inscritos/comprobante/${p.id}` : null,
  }));
  return c.json({ items });
});