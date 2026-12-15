import { normalizarInstitucionFinanciera } from '@cafecabra/shared';
import type { AppBindings } from '../config/bindings';
import { publicarEvento } from '../realtime/publish';

interface NotifPendiente {
  id: number;
  monto: number;
  banco_origen: string | null;
  cuenta_origen: string | null;
  cuenta_destino: string | null;
}

export async function conciliarPagos(env: AppBindings): Promise<void> {
  const d1 = env.cafe_cabra_agenda_db;

  const cfg = await d1.prepare("SELECT valor FROM configuracion WHERE clave='pago:numero_cuenta'").first<{ valor: string }>();
  const destinoCafe = (cfg?.valor ?? '').replace(/\D/g, '').slice(-4) || null;

  const pendientes = await d1.prepare(
    "SELECT id, monto, banco_origen, cuenta_origen, cuenta_destino FROM notificaciones_pago WHERE estado='PENDIENTE' AND monto IS NOT NULL"
  ).all<NotifPendiente>();

  let conciliadas = 0;

  for (const n of pendientes.results ?? []) {
    if (destinoCafe && n.cuenta_destino && n.cuenta_destino !== destinoCafe) continue;

    const banco = n.banco_origen ? normalizarInstitucionFinanciera(n.banco_origen) : null;

    const candidatas = await d1.prepare(`
      SELECT id FROM reservas
      WHERE estado='RESERVADO' AND monto_esperado = ?
        AND (? IS NULL OR banco_origen = ?)
        AND (? IS NULL OR cuenta_origen = ?)
        AND (expira_en IS NULL OR expira_en > unixepoch())
    `).bind(n.monto, banco, banco, n.cuenta_origen, n.cuenta_origen).all<{ id: number }>();

    const ids = (candidatas.results ?? []).map(r => r.id);
    if (ids.length !== 1) continue;

    const reservaId = ids[0];
    const confirmada = await d1.prepare(
      "UPDATE reservas SET estado='CONFIRMADO', origen_confirmacion='SISTEMA', confirmado_en=unixepoch(), actualizado_en=unixepoch() WHERE id=? AND estado='RESERVADO'"
    ).bind(reservaId).run();

    if ((confirmada.meta?.changes ?? 0) === 1) {
      await d1.prepare(
        "UPDATE notificaciones_pago SET reserva_id=?, estado='CONCILIADO', actualizado_en=unixepoch() WHERE id=? AND estado='PENDIENTE'"
      ).bind(reservaId, n.id).run();
      conciliadas++;
      try {
        await d1.prepare("INSERT INTO notificacion (tipo, texto, referencia_id) VALUES ('PAGO_CONCILIADO', ?, ?)")
          .bind(`Pago conciliado automáticamente para la reserva #${reservaId}`, reservaId).run();
      } catch { /* la campanita es opcional */ }
    }
  }

  if (conciliadas > 0) await publicarEvento(env, { tipo: 'CUPO_CAMBIO', ts: Date.now() });
}