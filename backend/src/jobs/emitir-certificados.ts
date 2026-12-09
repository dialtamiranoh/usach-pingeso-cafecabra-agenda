import type { AppBindings } from '../config/bindings';
import { emitirTodo } from '../services/certificado-flujo';
import { crearNotificacionD1 } from '../services/notificaciones';

// Cron: emite el certificado de quienes ya completaron su curso (inscripción confirmada, asistencia marcada,
// evento con certificado y última fecha ya pasada), guarda su PDF y, si está activado, lo envía por correo.
// Idempotente: no repite certificados.
export async function emitirCertificados(env: AppBindings): Promise<void> {
  const { emitidos } = await emitirTodo(env, null);
  if (emitidos > 0) await crearNotificacionD1(env.cafe_cabra_agenda_db, 'CERTIFICADOS_EMITIDOS', `${emitidos} ${emitidos === 1 ? 'certificado emitido' : 'certificados emitidos'} automáticamente`);
  // Limpieza de los contadores de la verificación pública (más de un día de antigüedad).
  await env.cafe_cabra_agenda_db.prepare("DELETE FROM rateLimit WHERE key LIKE 'cert-verify:%' AND last_request < (unixepoch()-86400)*1000").run();
}
