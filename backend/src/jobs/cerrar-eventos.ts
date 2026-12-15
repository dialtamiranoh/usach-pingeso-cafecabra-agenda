import type { AppBindings } from '../config/bindings';
import { publicarEvento } from '../realtime/publish';

// Cierra automáticamente los eventos ABIERTO cuya última jornada ya pasó, para que dejen de
// aparecer en el catálogo y de aceptar inscripciones. Así "finalizado" deja de ser solo una
// etiqueta del panel y queda persistido como CERRADO (misma puerta que el cierre manual).
// La fecha de corte usa la zona horaria de Chile (UTC-4 como margen para no cerrar un curso
// durante su último día); se cierra solo a partir del día siguiente a la última jornada.
export async function cerrarEventosFinalizados(env: AppBindings): Promise<void> {
  const resultado = await env.cafe_cabra_agenda_db.prepare(`
    UPDATE eventos SET estado='CERRADO', actualizado_en=unixepoch()
    WHERE estado='ABIERTO'
      AND EXISTS (SELECT 1 FROM fechas f WHERE f.evento_id=eventos.id)
      AND (SELECT MAX(f.fecha) FROM fechas f WHERE f.evento_id=eventos.id) < date('now','-4 hours')
  `).run();
  const cerrados = resultado.meta?.changes ?? 0;
  if (cerrados > 0) {
    // Avisa a los paneles para que refresquen el catálogo y el listado de eventos en vivo.
    await publicarEvento(env, { tipo: 'CATALOGO_CAMBIO', ts: Date.now() });
  }
}
