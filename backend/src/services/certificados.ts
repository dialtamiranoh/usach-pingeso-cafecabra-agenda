import type { AdminCertificate, AdminCertificateList, CertificateVerification, EnrollmentCertificateCell, PublicCertificateVerification } from '@cafecabra/shared';

export class CertificadoError extends Error {
  constructor(message: string, public status: 400 | 404 | 409 = 409) { super(message); }
}

/* ── Número de certificado ────────────────────────────────────────────────
   CC<AAAAMMDD><6 AL AZAR>   Ejemplo: CC20261207K7Q2M9
   AAAAMMDD  fecha de emisión (hora de Chile)
   6 al azar sin I ni O: un número no se puede deducir a partir de otro.
   La validez se comprueba siempre contra la base: el número solo es válido si existe. */
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 símbolos
// CC + AAAAMMDD + caracteres al azar (ej. CC20261207K7Q2M9).
export const FORMATO_NUMERO = /^[A-Z0-9]{8,30}$/;

export function generarNumero(fechaIso: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const azar = Array.from(bytes, b => ALFABETO[b % 32]).join(''); // 256 es múltiplo de 32: sin sesgo
  return `CC${fechaIso.replaceAll('-', '')}${azar}`; // CC + AAAAMMDD + azar
}

export function normalizarNumero(valor: string): string {
  return valor.trim().toUpperCase().replace(/\s+/g, '');
}

/* ── Fechas ─────────────────────────────────────────────────────────────── */
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// 'YYYY-MM-DD' de hoy en Chile. Las fechas de los cursos son días calendario locales.
export function fechaChile(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
const partes = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return { y, m, d }; };
export function formatearFecha(iso: string): string {
  const { y, m, d } = partes(iso);
  return `${d} de ${MESES[m - 1]} de ${y}`;
}
// "15 de marzo de 2026", "del 15 al 16 de marzo de 2026" o "del 30 de marzo al 2 de abril de 2026".
export function formatearRango(inicio: string, fin: string): string {
  if (inicio === fin) return formatearFecha(inicio);
  const a = partes(inicio), b = partes(fin);
  if (a.y === b.y && a.m === b.m) return `del ${a.d} al ${b.d} de ${MESES[b.m - 1]} de ${b.y}`;
  if (a.y === b.y) return `del ${a.d} de ${MESES[a.m - 1]} al ${b.d} de ${MESES[b.m - 1]} de ${b.y}`;
  return `del ${formatearFecha(inicio)} al ${formatearFecha(fin)}`;
}
export function fechaIsoValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const d = new Date(`${valor}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === valor;
}

/* ── Consultas ──────────────────────────────────────────────────────────── */
export type CertRow = {
  id: number; numero: string; reservaId: number; attendee: string; email: string | null; course: string;
  startDate: string; endDate: string; issuedAt: number;
  pdfKey: string | null; emailStatus: AdminCertificate['emailStatus']; emailSentAt: number | null;
};
export const SELECT = `SELECT c.id, c.numero, c.reserva_id AS reservaId, c.alumno_nombre AS attendee, r.reservado_por_correo AS email,
  c.curso_nombre AS course, c.fecha_inicio AS startDate, c.fecha_fin AS endDate, c.emitido_en AS issuedAt,
  c.pdf_clave AS pdfKey, c.correo_estado AS emailStatus, c.correo_enviado_en AS emailSentAt
  FROM certificados c JOIN reservas r ON r.id=c.reserva_id`;
export function toItem(row: CertRow): AdminCertificate {
  const { pdfKey, ...rest } = row;
  return { ...rest, stored: Boolean(pdfKey), dateText: formatearRango(row.startDate, row.endDate) };
}

// Búsqueda sin tildes ni mayúsculas ("anais" encuentra Anaís y ANAÍS). SQLite solo baja a minúsculas las letras sin tilde,
// por eso se quitan las tildes con REPLACE en la columna y con normalize() en lo que escribe la persona.
const TILDES: Array<[string, string]> = [['á', 'a'], ['é', 'e'], ['í', 'i'], ['ó', 'o'], ['ú', 'u'], ['ü', 'u'], ['ñ', 'n'], ['Á', 'a'], ['É', 'e'], ['Í', 'i'], ['Ó', 'o'], ['Ú', 'u'], ['Ü', 'u'], ['Ñ', 'n']];
const sinTildesSql = (columna: string) => TILDES.reduce((expr, [con, sin]) => `replace(${expr},'${con}','${sin}')`, `lower(${columna})`);
export const sinTildes = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// Acepta fechas como 2026-12-08, 08/12/2026, 8-12-2026 o 08.12.2026. Devuelve 'AAAA-MM-DD' o null.
export function fechaDeBusqueda(texto: string): string | null {
  const m = texto.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/) ?? texto.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return null;
  const [anio, mes, dia] = m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
  const iso = `${anio}-${mes.padStart(2, '0')}-${dia.padStart(2, '0')}`;
  const fecha = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== iso ? null : iso;
}

// Segundos (inicio y fin) del día de Chile indicado: sirve para buscar por la fecha de emisión.
function rangoDiaChile(iso: string): [number, number] | null {
  const [y, m, d] = iso.split('-').map(Number);
  for (const desfase of [3, 4]) { // Chile está en UTC-3 (verano) o UTC-4 (invierno)
    const inicio = Date.UTC(y, m - 1, d, desfase) / 1000;
    if (fechaChile(new Date(inicio * 1000)) === iso && fechaChile(new Date((inicio - 1) * 1000)) !== iso) return [inicio, inicio + 86400];
  }
  return null;
}

export function filtroCertificados(search: string) {
  const texto = sinTildes(search);
  if (!texto) return { where: ' WHERE 1=1', values: [] as Array<string | number> };
  const columnas = ['c.numero', 'c.alumno_nombre', 'c.curso_nombre', 'r.reservado_por_correo'];
  const condiciones = columnas.map(col => `instr(${sinTildesSql(col)},?)>0`);
  const values: Array<string | number> = columnas.map(() => texto);
  // Fechas del curso (también parciales, como 2026-12) y fecha de emisión (cuando se escribe el día completo).
  condiciones.push('instr(c.fecha_inicio,?)>0', 'instr(c.fecha_fin,?)>0'); values.push(texto, texto);
  const iso = fechaDeBusqueda(texto);
  if (iso) {
    condiciones.push('c.fecha_inicio=?', 'c.fecha_fin=?'); values.push(iso, iso);
    const rango = rangoDiaChile(iso);
    if (rango) { condiciones.push('(c.emitido_en>=? AND c.emitido_en<?)'); values.push(rango[0], rango[1]); }
  }
  return { where: ` WHERE (${condiciones.join(' OR ')})`, values };
}

// "Curso completado" = reserva CONFIRMADA de un evento que incluye certificado, con edición asignada
// y no cancelada, donde el administrador marcó que la persona ASISTIÓ, y cuya última fecha ya pasó
// (?1 = hoy en Chile, 'YYYY-MM-DD').
const ELEGIBLES = `FROM reservas r
  JOIN eventos e ON e.id=r.evento_id
  JOIN ediciones d ON d.id=r.edicion_id AND d.evento_id=r.evento_id
  WHERE r.estado='CONFIRMADO' AND r.asistio=1 AND e.incluye_certificado=1 AND e.estado!='CANCELADO' AND d.estado!='CANCELADO'
    AND (e.tiene_prueba=0 OR r.aprobo=1)
    AND NOT EXISTS (SELECT 1 FROM certificados c WHERE c.reserva_id=r.id)
    AND (SELECT MAX(f.fecha) FROM fechas f WHERE f.edicion_id=d.id AND f.evento_id=d.evento_id) < ?1`;

export async function countPending(db: D1Database, hoy: string): Promise<number> {
  const row = await db.prepare(`SELECT COUNT(*) AS total ${ELEGIBLES}`).bind(hoy).first<{ total: number }>();
  return row?.total ?? 0;
}

const CLAVE_ENVIO = 'certificados:envio_automatico';
export async function envioAutomatico(db: D1Database): Promise<boolean> {
  const row = await db.prepare('SELECT valor FROM configuracion WHERE clave=?').bind(CLAVE_ENVIO).first<{ valor: string | null }>();
  return row?.valor === '1';
}
export async function fijarEnvioAutomatico(db: D1Database, activo: boolean, actor: string): Promise<void> {
  await db.prepare(`INSERT INTO configuracion (clave,valor,actualizado_por,actualizado_en) VALUES (?,?,?,unixepoch())
    ON CONFLICT(clave) DO UPDATE SET valor=excluded.valor, actualizado_por=excluded.actualizado_por, actualizado_en=excluded.actualizado_en`)
    .bind(CLAVE_ENVIO, activo ? '1' : '0', actor).run();
}

export async function listCertificates(db: D1Database, search: string, page: number, hoy = fechaChile()): Promise<AdminCertificateList> {
  const { where, values } = filtroCertificados(search);
  const [count, rows, pending, autoEmail, correos] = await Promise.all([
    db.prepare(`SELECT COUNT(*) AS total FROM certificados c JOIN reservas r ON r.id=c.reserva_id${where}`).bind(...values).first<{ total: number }>(),
    db.prepare(`${SELECT}${where} ORDER BY c.emitido_en DESC, c.id DESC LIMIT 20 OFFSET ?`).bind(...values, (page - 1) * 20).all<CertRow>(),
    countPending(db, hoy),
    envioAutomatico(db),
    // Contador de correos: sobre todos los certificados, sin importar la búsqueda.
    db.prepare("SELECT COUNT(*) AS total, COALESCE(SUM(correo_estado='ENVIADO'),0) AS enviados FROM certificados").first<{ total: number; enviados: number }>(),
  ]);
  return { items: rows.results.map(toItem), total: count?.total ?? 0, page, pageSize: 20, pending, autoEmail, emailsSent: correos?.enviados ?? 0, emailsTotal: correos?.total ?? 0 };
}

export async function getCertificateRow(db: D1Database, id: number): Promise<CertRow> {
  const row = await db.prepare(`${SELECT} WHERE c.id=?`).bind(id).first<CertRow>();
  if (!row) throw new CertificadoError('El certificado no existe.', 404);
  return row;
}
export const getCertificate = async (db: D1Database, id: number) => toItem(await getCertificateRow(db, id));

export async function certificateByReserva(db: D1Database, reservaId: number): Promise<AdminCertificate | null> {
  const row = await db.prepare(`${SELECT} WHERE c.reserva_id=?`).bind(reservaId).first<CertRow>();
  return row ? toItem(row) : null;
}

export async function verifyCertificate(db: D1Database, raw: string): Promise<CertificateVerification> {
  const numero = normalizarNumero(raw);
  if (!FORMATO_NUMERO.test(numero)) return { result: 'FORMATO_INVALIDO', certificate: null };
  const row = await db.prepare(`${SELECT} WHERE c.numero=?`).bind(numero).first<CertRow>();
  if (!row) return { result: 'NO_ENCONTRADO', certificate: null };
  return { result: 'VALIDO', certificate: toItem(row) };
}

// "María José Peña Núñez" -> "María J. P. N." (la página pública no muestra el nombre completo).
export function abreviarNombre(nombre: string): string {
  const [primero, ...resto] = nombre.trim().split(/\s+/);
  return [primero, ...resto.filter(Boolean).map(p => `${[...p][0].toUpperCase()}.`)].join(' ');
}
export async function verifyPublic(db: D1Database, raw: string): Promise<PublicCertificateVerification> {
  const { result, certificate } = await verifyCertificate(db, raw);
  if (!certificate) return { result };
  return { result, numero: certificate.numero, course: certificate.course, dateText: certificate.dateText,
    attendee: abreviarNombre(certificate.attendee), issuedAt: certificate.issuedAt };
}

/* ── CSV ────────────────────────────────────────────────────────────────── */
const celda = (valor: unknown): string => {
  let texto = valor == null ? '' : String(valor);
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`; // evita fórmulas al abrirlo en Excel
  return `"${texto.replaceAll('"', '""')}"`;
};
const fechaHora = (epoch: number | null) => epoch ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Santiago', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(epoch * 1000)) : '';
export const MAX_CSV = 5000;
export async function exportarCsv(db: D1Database, search: string): Promise<string> {
  const { where, values } = filtroCertificados(search);
  const { results } = await db.prepare(`${SELECT}${where} ORDER BY c.emitido_en DESC, c.id DESC LIMIT ${MAX_CSV}`).bind(...values).all<CertRow>();
  const cabecera = ['Número', 'Participante', 'Correo', 'Curso', 'Inicio', 'Término', 'Emitido', 'Correo enviado', 'Fecha envío'];
  const filas = results.map(r => [r.numero, r.attendee, r.email, r.course, r.startDate, r.endDate,
    fechaHora(r.issuedAt), ({ PENDIENTE: 'Pendiente', ENVIANDO: 'Enviando', ENVIADO: 'Enviado', ERROR: 'Error' })[r.emailStatus],
    fechaHora(r.emailSentAt)].map(celda).join(','));
  return '\uFEFF' + [cabecera.map(celda).join(','), ...filas].join('\r\n') + '\r\n';
}

/* ── Emisión ────────────────────────────────────────────────────────────── */
type Datos = { reservaId: number; alumno: string; curso: string; inicio: string; fin: string };

// Idempotente: si la reserva ya tiene certificado, lo devuelve. La unicidad del número y de la
// reserva la garantizan los índices únicos: si dos emisiones coinciden, la que pierde reintenta.
async function crear(db: D1Database, datos: Datos, actor: string | null, hoy: string): Promise<{ id: number; numero: string; created: boolean }> {
  const anio = Number(hoy.slice(0, 4));
  for (let intento = 0; intento < 8; intento++) {
    const existente = await db.prepare('SELECT id, numero FROM certificados WHERE reserva_id=?').bind(datos.reservaId).first<{ id: number; numero: string }>();
    if (existente) return { ...existente, created: false };
    const siguiente = await db.prepare('SELECT COALESCE(MAX(secuencia),0)+1 AS n FROM certificados WHERE anio=?').bind(anio).first<{ n: number }>();
    const numero = generarNumero(hoy);
    try {
      const fila = await db.prepare(`INSERT INTO certificados (reserva_id, numero, anio, secuencia, alumno_nombre, curso_nombre, fecha_inicio, fecha_fin, emitido_por)
        VALUES (?,?,?,?,?,?,?,?,?) RETURNING id`).bind(datos.reservaId, numero, anio, siguiente!.n, datos.alumno, datos.curso, datos.inicio, datos.fin, actor).first<{ id: number }>();
      return { id: fila!.id, numero, created: true };
    } catch (error) {
      const texto = `${error instanceof Error ? `${error.message} ${String(error.cause ?? '')}` : String(error)}`;
      if (!/UNIQUE/i.test(texto)) throw error;
    }
  }
  throw new CertificadoError('No pudimos asignar un número de certificado. Intenta nuevamente.');
}

// Emite los certificados de las reservas que ya completaron su curso y asistieron. Procesa hasta
// `limite` por llamada; el resto queda pendiente. Devuelve los ids creados para guardar el PDF y enviarlos.
export async function emitirPendientes(db: D1Database, actor: string | null, limite = 100, ahora = new Date()) {
  const hoy = fechaChile(ahora);
  const { results } = await db.prepare(`SELECT r.id AS reservaId, r.reservado_para_nombre AS alumno, e.nombre AS curso,
      (SELECT MIN(f.fecha) FROM fechas f WHERE f.edicion_id=d.id AND f.evento_id=d.evento_id) AS inicio,
      (SELECT MAX(f.fecha) FROM fechas f WHERE f.edicion_id=d.id AND f.evento_id=d.evento_id) AS fin
    ${ELEGIBLES} ORDER BY r.id LIMIT ?2`).bind(hoy, limite).all<Datos>();
  const ids: number[] = [];
  for (const datos of results) { const hecho = await crear(db, datos, actor, hoy); if (hecho.created) ids.push(hecho.id); }
  return { emitidos: ids.length, ids, pendientes: await countPending(db, hoy) };
}

// Asistencia y certificado de varias inscripciones a la vez, para la tabla de inscritos.
export async function celdasCertificado(db: D1Database, ids: number[], hoy = fechaChile()): Promise<Map<number, EnrollmentCertificateCell>> {
  const celdas = new Map<number, EnrollmentCertificateCell>();
  if (!ids.length) return celdas;
  const { results } = await db.prepare(`SELECT r.id, r.estado, r.asistio, r.aprobo, e.tiene_prueba AS tienePrueba, e.incluye_certificado AS incluye, c.id AS certId, c.numero,
      (SELECT MIN(f.fecha) FROM fechas f WHERE f.edicion_id=r.edicion_id) AS inicio,
      (SELECT MAX(f.fecha) FROM fechas f WHERE f.edicion_id=r.edicion_id) AS fin
    FROM reservas r JOIN eventos e ON e.id=r.evento_id LEFT JOIN certificados c ON c.reserva_id=r.id
    WHERE r.id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<{ id: number; estado: string; asistio: number | null; aprobo: number | null; tienePrueba: number; incluye: number; certId: number | null; numero: string | null; inicio: string | null; fin: string | null }>();
  for (const r of results) celdas.set(r.id, {
    eligible: r.estado === 'CONFIRMADO' && Boolean(r.incluye) && Boolean(r.inicio && r.fin),
    attended: r.asistio == null ? null : Boolean(r.asistio),
    hasTest: Boolean(r.tienePrueba), approved: r.aprobo == null ? null : Boolean(r.aprobo),
    started: Boolean(r.inicio && r.inicio <= hoy), finished: Boolean(r.fin && r.fin < hoy),
    certificate: r.certId ? { id: r.certId, numero: r.numero! } : null,
  });
  return celdas;
}

// Emite el certificado de una sola inscripción con las reglas automáticas (asistió y el curso ya terminó).
export async function emitirUno(db: D1Database, reservaId: number, actor: string, ahora = new Date()) {
  const hoy = fechaChile(ahora);
  const { results } = await db.prepare(`SELECT r.id AS reservaId, r.reservado_para_nombre AS alumno, e.nombre AS curso,
      (SELECT MIN(f.fecha) FROM fechas f WHERE f.edicion_id=d.id AND f.evento_id=d.evento_id) AS inicio,
      (SELECT MAX(f.fecha) FROM fechas f WHERE f.edicion_id=d.id AND f.evento_id=d.evento_id) AS fin
    ${ELEGIBLES} AND r.id=?2`).bind(hoy, reservaId).all<Datos>();
  if (!results.length) {
    const c = (await celdasCertificado(db, [reservaId], hoy)).get(reservaId);
    if (!c) throw new CertificadoError('La inscripción no existe.', 404);
    if (c.certificate) throw new CertificadoError(`Esta inscripción ya tiene el certificado ${c.certificate.numero}.`);
    if (!c.eligible) throw new CertificadoError('Esta inscripción no puede recibir certificado: debe estar confirmada, con fecha asignada y en un curso que lo incluya.');
    if (c.attended !== true) throw new CertificadoError('Primero marca que la persona asistió.');
    if (c.hasTest && c.approved !== true) throw new CertificadoError('Primero marca que la persona aprobó la prueba.');
    throw new CertificadoError('El curso aún no termina. Cuando termine se emitirá solo, o usa «Ver detalle» para emitirlo individualmente.');
  }
  const hecho = await crear(db, results[0], actor, hoy);
  return { id: hecho.id, numero: hecho.numero, created: hecho.created };
}

/* ── Estado de una inscripción (para el detalle) ───────────────────────── */
export async function infoReserva(db: D1Database, reservaId: number, hoy = fechaChile()) {
  const r = await db.prepare(`SELECT r.id, r.estado, r.reservado_para_nombre AS attendee, r.asistio, r.aprobo, e.tiene_prueba AS tienePrueba, r.edicion_id AS editionId,
      e.incluye_certificado AS incluye, e.nombre AS curso,
      (SELECT MIN(f.fecha) FROM fechas f WHERE f.edicion_id=r.edicion_id) AS inicio,
      (SELECT MAX(f.fecha) FROM fechas f WHERE f.edicion_id=r.edicion_id) AS fin
    FROM reservas r JOIN eventos e ON e.id=r.evento_id WHERE r.id=?`).bind(reservaId).first<{ id: number; estado: string; attendee: string; asistio: number | null; aprobo: number | null; tienePrueba: number; editionId: string | null; incluye: number; curso: string; inicio: string | null; fin: string | null }>();
  if (!r) throw new CertificadoError('La inscripción no existe.', 404);
  const certificate = await certificateByReserva(db, reservaId);
  const blockReason = certificate ? null : r.estado !== 'CONFIRMADO' ? 'La inscripción no está confirmada.' : !r.incluye ? 'Este evento no incluye certificado.' : null;
  return { r, certificate, info: {
    reservaId, attendee: r.attendee, attended: r.asistio == null ? null : Boolean(r.asistio), certificate,
    hasTest: Boolean(r.tienePrueba), approved: r.aprobo == null ? null : Boolean(r.aprobo),
    blockReason,
  } };
}

