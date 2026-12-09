import type { AttendanceDetail, AttendanceEdition } from '@cafecabra/shared';
import { CertificadoError, fechaChile, formatearRango } from './certificados';

// Asistencia por edición: el administrador marca quién asistió entre las inscripciones confirmadas.
// Solo se puede marcar desde el primer día de la edición. Sin marca, no hay certificado automático.
type EdRow = { id: string; eventId: number; event: string; startDate: string; endDate: string; confirmed: number; attended: number; notAttended: number };
const ED = `SELECT d.id AS id, e.id AS eventId, e.nombre AS event,
    (SELECT MIN(f.fecha) FROM fechas f WHERE f.edicion_id=d.id) AS startDate,
    (SELECT MAX(f.fecha) FROM fechas f WHERE f.edicion_id=d.id) AS endDate,
    (SELECT COUNT(*) FROM reservas r WHERE r.edicion_id=d.id AND r.estado='CONFIRMADO') AS confirmed,
    (SELECT COUNT(*) FROM reservas r WHERE r.edicion_id=d.id AND r.estado='CONFIRMADO' AND r.asistio=1) AS attended,
    (SELECT COUNT(*) FROM reservas r WHERE r.edicion_id=d.id AND r.estado='CONFIRMADO' AND r.asistio=0) AS notAttended
  FROM ediciones d JOIN eventos e ON e.id=d.evento_id
  WHERE e.incluye_certificado=1 AND e.estado!='CANCELADO' AND d.estado!='CANCELADO'`;
const toEdition = (r: EdRow): AttendanceEdition => ({ id: r.id, eventId: r.eventId, event: r.event, dateText: formatearRango(r.startDate, r.endDate),
  confirmed: r.confirmed, attended: r.attended, notAttended: r.notAttended, unmarked: r.confirmed - r.attended - r.notAttended });

export async function listAttendanceEditions(db: D1Database, hoy = fechaChile()): Promise<AttendanceEdition[]> {
  const { results } = await db.prepare(`SELECT * FROM (${ED}) WHERE startDate IS NOT NULL AND startDate<=? AND confirmed>0 ORDER BY startDate DESC, id LIMIT 60`).bind(hoy).all<EdRow>();
  return results.map(toEdition);
}

async function loadEdition(db: D1Database, id: string): Promise<EdRow> {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new CertificadoError('Edición inválida.', 400);
  const row = await db.prepare(`SELECT * FROM (${ED}) WHERE id=?`).bind(id).first<EdRow>();
  if (!row || !row.startDate) throw new CertificadoError('La edición no existe, no tiene fechas o su evento no incluye certificado.', 404);
  return row;
}

export async function attendanceDetail(db: D1Database, id: string): Promise<AttendanceDetail> {
  const edition = await loadEdition(db, id);
  const { results } = await db.prepare(`SELECT r.id AS reservaId, r.reservado_para_nombre AS name, r.reservado_por_correo AS email, r.asistio AS attended, c.numero AS certificate
    FROM reservas r LEFT JOIN certificados c ON c.reserva_id=r.id
    WHERE r.edicion_id=? AND r.estado='CONFIRMADO' ORDER BY lower(r.reservado_para_nombre), r.id`).bind(id)
    .all<{ reservaId: number; name: string; email: string; attended: number | null; certificate: string | null }>();
  return { edition: toEdition(edition), people: results.map(p => ({ ...p, attended: p.attended == null ? null : Boolean(p.attended) })) };
}

export type Marca = { reservaId: number; asistio: boolean | null };
export async function saveAttendance(db: D1Database, editionId: string, marks: unknown, actor: string, hoy = fechaChile()): Promise<AttendanceDetail> {
  if (!Array.isArray(marks) || marks.length < 1 || marks.length > 500) throw new CertificadoError('Solicitud inválida.', 400);
  const lista: Marca[] = [];
  for (const m of marks) {
    const reservaId = Number(m?.reservaId);
    if (!Number.isSafeInteger(reservaId) || reservaId < 1 || (m.asistio !== true && m.asistio !== false && m.asistio !== null)) throw new CertificadoError('Solicitud inválida.', 400);
    lista.push({ reservaId, asistio: m.asistio });
  }
  const edition = await loadEdition(db, editionId);
  if (edition.startDate > hoy) throw new CertificadoError('Aún no se puede marcar la asistencia: la edición no ha comenzado.');
  // Quien ya tiene certificado no puede pasar a "no asistió".
  const conCertificado = await db.prepare(`SELECT r.id FROM reservas r JOIN certificados c ON c.reserva_id=r.id
    WHERE r.edicion_id=? AND r.id IN (${lista.map(() => '?').join(',')})`).bind(editionId, ...lista.map(m => m.reservaId)).all<{ id: number }>();
  const bloqueadas = new Set(conCertificado.results.map(r => r.id));
  if (lista.some(m => m.asistio !== true && bloqueadas.has(m.reservaId))) throw new CertificadoError('Hay personas que ya tienen certificado: no se puede cambiar su asistencia.');
  await db.batch(lista.map(m => db.prepare(`UPDATE reservas SET asistio=?, asistencia_por=?, asistencia_en=unixepoch()
    WHERE id=? AND edicion_id=? AND estado='CONFIRMADO'`).bind(m.asistio === null ? null : m.asistio ? 1 : 0, actor, m.reservaId, editionId)));
  return attendanceDetail(db, editionId);
}

// Marca si la persona aprobó la prueba final (solo cursos con prueba y desde que el curso comenzó).
export async function saveReservaApproval(db: D1Database, reservaId: number, aprobo: boolean | null, actor: string, hoy = fechaChile()) {
  const r = await db.prepare(`SELECT r.edicion_id AS editionId, r.estado, e.tiene_prueba AS tienePrueba, c.id AS certId,
      (SELECT MIN(f.fecha) FROM fechas f WHERE f.edicion_id=r.edicion_id) AS inicio
    FROM reservas r JOIN eventos e ON e.id=r.evento_id LEFT JOIN certificados c ON c.reserva_id=r.id WHERE r.id=?`).bind(reservaId)
    .first<{ editionId: string | null; estado: string; tienePrueba: number; certId: number | null; inicio: string | null }>();
  if (!r) throw new CertificadoError('La inscripción no existe.', 404);
  if (!r.tienePrueba) throw new CertificadoError('Este curso no tiene prueba.');
  if (r.estado !== 'CONFIRMADO' || !r.editionId || !r.inicio) throw new CertificadoError('La inscripción debe estar confirmada y con fecha asignada.');
  if (r.inicio > hoy) throw new CertificadoError('Aún no se puede marcar: el curso no ha comenzado.');
  if (r.certId && aprobo !== true) throw new CertificadoError('Esta persona ya tiene certificado: no se puede cambiar su aprobación.');
  await db.prepare('UPDATE reservas SET aprobo=?, asistencia_por=?, asistencia_en=unixepoch() WHERE id=?').bind(aprobo === null ? null : aprobo ? 1 : 0, actor, reservaId).run();
}

// Marca la asistencia de una sola inscripción (desde su detalle).
export async function saveReservaAttendance(db: D1Database, reservaId: number, asistio: boolean | null, actor: string, hoy = fechaChile()) {
  const r = await db.prepare('SELECT edicion_id AS editionId FROM reservas WHERE id=?').bind(reservaId).first<{ editionId: string | null }>();
  if (!r) throw new CertificadoError('La inscripción no existe.', 404);
  if (!r.editionId) throw new CertificadoError('Esta inscripción no tiene fecha asignada: asígnala antes de marcar la asistencia.');
  await saveAttendance(db, r.editionId, [{ reservaId, asistio }], actor, hoy);
}
