import { sql } from 'drizzle-orm';
import { createDb } from '../db';
import type { AppBindings } from '../config/bindings';
import { publicarEvento } from '../realtime/publish';
import { crearNotificacion } from '../services/notificaciones';

// RF-11: pasa a EXPIRADO las reservas RESERVADO cuyo plazo de pago venció,
// liberando el cupo (una reserva EXPIRADO no cuenta como ocupada).
export async function expireReservations(env: AppBindings): Promise<void> {
  const db = createDb(env.cafe_cabra_agenda_db);
  // Ids que vencen ahora, para poder enlazar la notificación al registro exacto cuando es una sola.
  const porVencer = await env.cafe_cabra_agenda_db
    .prepare(`SELECT id FROM reservas WHERE estado='RESERVADO' AND expira_en IS NOT NULL AND expira_en <= unixepoch()`)
    .all<{ id: number }>();
  const ids = porVencer.results ?? [];
  const resultado = await db.run(sql`
    UPDATE reservas SET estado='EXPIRADO', actualizado_en=unixepoch()
    WHERE estado='RESERVADO' AND expira_en IS NOT NULL AND expira_en <= unixepoch()
  `);
  // Si se liberó al menos un cupo, se avisa a los paneles para que refresquen en vivo.
  const expiradas = resultado.meta?.changes ?? 0;
  if (expiradas > 0) {
    await publicarEvento(env, { tipo: 'RESERVA_EXPIRADA', ts: Date.now() });
    // Con una sola reserva vencida, la notificación lleva al detalle exacto; con varias, a la lista de Inscritos.
    const referenciaId = expiradas === 1 && ids.length === 1 ? ids[0].id : null;
    await crearNotificacion(db, 'RESERVA_EXPIRADA', `${expiradas} ${expiradas === 1 ? 'reserva expiró' : 'reservas expiraron'} por falta de pago`, referenciaId);
  }
}