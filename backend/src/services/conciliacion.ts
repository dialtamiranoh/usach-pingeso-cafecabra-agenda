import { normalizarInstitucionFinanciera } from '@cafecabra/shared';
import type { AppBindings } from '../config/bindings';
import { publicarEvento } from '../realtime/publish';

interface NotifPendiente {
  id: number;
  monto: number;
  nombre_origen: string | null;
  banco_origen: string | null;
  cuenta_origen: string | null;
  cuenta_destino: string | null;
}

interface Candidata {
  id: number;
  reservado_por_nombre: string;
}

// Tokens de un nombre para comparar: minúsculas, sin tildes, sin signos, de 2+ caracteres.
function tokensNombre(nombre: string): string[] {
  return nombre
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/).filter(t => t.length >= 2);
}

// Los nombres calzan si comparten al menos 2 tokens (p. ej. nombre + apellido). Tolera segundo
// nombre, segundo apellido, orden distinto y tildes, sin exigir coincidencia exacta.
function nombresCoinciden(a: string, b: string): boolean {
  const ta = tokensNombre(a), tb = tokensNombre(b);
  if (ta.length < 2 || tb.length < 2) return false;
  return ta.filter(t => tb.includes(t)).length >= 2;
}

// Concilia automáticamente los comprobantes PENDIENTE. Reglas (todas obligatorias salvo la cuenta
// de origen): la cuenta de destino debe ser la de Café, el monto debe calzar con el esperado, el
// banco de origen debe coincidir, y el nombre del pagador debe calzar con el del inscrito. La
// cuenta de origen se exige solo cuando el comprobante la trae (muchos avisos del banco no la
// incluyen). Si falta algún dato obligatorio o el calce no es único, se deja para revisión manual.
export async function conciliarPagos(env: AppBindings): Promise<void> {
  const d1 = env.cafe_cabra_agenda_db;

  const cfg = await d1.prepare("SELECT valor FROM configuracion WHERE clave='pago:numero_cuenta'").first<{ valor: string }>();
  const destinoCafe = (cfg?.valor ?? '').replace(/\D/g, '').slice(-4) || null;
  if (!destinoCafe) return; // sin la cuenta de Café configurada no se puede verificar el destino

  const pendientes = await d1.prepare(
    "SELECT id, monto, nombre_origen, banco_origen, cuenta_origen, cuenta_destino FROM notificaciones_pago WHERE estado='PENDIENTE' AND monto IS NOT NULL"
  ).all<NotifPendiente>();

  let conciliadas = 0;

  for (const n of pendientes.results ?? []) {
    // Obligatorios: destino = Café, y que vengan banco y nombre. Si falta algo, queda manual.
    if (!n.cuenta_destino || n.cuenta_destino !== destinoCafe) continue;
    if (!n.banco_origen?.trim() || !n.nombre_origen?.trim()) continue;

    const banco = normalizarInstitucionFinanciera(n.banco_origen);

    // Candidatas por monto + banco (+ cuenta de origen solo si el comprobante la trae), vigentes.
    const candidatas = await d1.prepare(`
      SELECT id, reservado_por_nombre FROM reservas
      WHERE estado='RESERVADO' AND monto_esperado = ?
        AND banco_origen = ?
        AND (? IS NULL OR cuenta_origen = ?)
        AND (expira_en IS NULL OR expira_en > unixepoch())
    `).bind(n.monto, banco, n.cuenta_origen, n.cuenta_origen).all<Candidata>();

    // Y el nombre del pagador debe calzar con el del inscrito.
    const matches = (candidatas.results ?? []).filter(r => nombresCoinciden(n.nombre_origen!, r.reservado_por_nombre));
    if (matches.length !== 1) continue;

    const reservaId = matches[0].id;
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
