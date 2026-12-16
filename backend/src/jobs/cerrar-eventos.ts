import type { AppBindings } from '../config/bindings';
import { publicarEvento } from '../realtime/publish';
import { ahoraChileISO } from '../utils/hora-chile';

// Cierra automáticamente los eventos ABIERTO cuya última jornada ya pasó, para que dejen de
// aparecer en el catálogo y de aceptar inscripciones. Así "finalizado" deja de ser solo una
// etiqueta del panel y queda persistido como CERRADO (misma puerta que el cierre manual).
// El corte considera fecha y hora de término de la última jornada, comparada contra la hora
// local de Chile (ahoraChileISO resuelve el horario de verano, sin offset fijo).
export async function cerrarEventosFinalizados(env: AppBindings): Promise<void> {
  const resultado = await env.cafe_cabra_agenda_db.prepare(`
    UPDATE eventos SET estado='CERRADO', actualizado_en=unixepoch()
    WHERE estado='ABIERTO'
      AND EXISTS (SELECT 1 FROM fechas f WHERE f.evento_id=eventos.id)
      AND (SELECT MAX(f.fecha || 'T' || COALESCE(substr(f.horario, instr(f.horario,'-')+1),'23:59')) FROM fechas f WHERE f.evento_id=eventos.id)
          < ?1
  `).bind(ahoraChileISO()).run();
  const cerrados = resultado.meta?.changes ?? 0;
  if (cerrados > 0) {
    // Avisa a los paneles para que refresquen el catálogo y el listado de eventos en vivo.
    await publicarEvento(env, { tipo: 'CATALOGO_CAMBIO', ts: Date.now() });
  }
}
