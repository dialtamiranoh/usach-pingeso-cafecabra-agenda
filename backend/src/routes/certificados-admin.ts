import { Hono } from 'hono';
import type { Context, Next } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { zipSync } from 'fflate';
import type { AppBindings } from '../config/bindings';
import { getAdminSession } from './admin';
import {
  CertificadoError, MAX_CSV, certificateByReserva, emitirUno, envioAutomatico, exportarCsv, filtroCertificados, fijarEnvioAutomatico,
  getCertificate, getCertificateRow, infoReserva, listCertificates, SELECT, verifyCertificate, type CertRow,
} from '../services/certificados';
import { obtenerPdf } from '../services/certificado-archivo';
import { completarEmision, emitirTodo } from '../services/certificado-flujo';
import { sendCertificateEmail, sendPendingCertificateEmails } from '../integrations/email/certificado';
import { attendanceDetail, listAttendanceEditions, saveAttendance, saveReservaApproval, saveReservaAttendance } from '../services/asistencia';
import { publicarEvento } from '../realtime/publish';

export const certificadoAdminRoutes = new Hono<{ Bindings: AppBindings; Variables: { adminId: string } }>();

const tooBig = (c: Context) => c.json({ error: 'Solicitud demasiado extensa.' }, 413);
certificadoAdminRoutes.use('/admin/certificados*', bodyLimit({ maxSize: 2000, onError: tooBig }));
certificadoAdminRoutes.use('/admin/asistencia*', bodyLimit({ maxSize: 60000, onError: tooBig }));
async function soloAdmin(c: Context<{ Bindings: AppBindings; Variables: { adminId: string } }>, next: Next) {
  const session = await getAdminSession(c.env, c.req.raw.headers);
  if (!session) return c.json({ error: 'Debes iniciar sesión como administrador.' }, 401);
  const active = await c.env.cafe_cabra_agenda_db.prepare('SELECT activo FROM user WHERE id=?').bind(session.user.id).first<{ activo: number }>();
  if (!active?.activo) return c.json({ error: 'Cuenta inactiva.' }, 401);
  c.set('adminId', session.user.id);
  // Las cookies de sesión no autorizan peticiones de otros sitios.
  if (c.req.method !== 'GET') {
    const origin = c.req.header('origin');
    if (origin && !c.env.BETTER_AUTH_TRUSTED_ORIGINS.split(',').map(value => value.trim()).includes(origin)) return c.json({ error: 'Origen no autorizado.' }, 403);
  }
  await next();
}
certificadoAdminRoutes.use('/admin/certificados*', soloAdmin);
certificadoAdminRoutes.use('/admin/asistencia*', soloAdmin);
certificadoAdminRoutes.use('/admin/aprobacion*', soloAdmin);
certificadoAdminRoutes.onError((error, c) => {
  if (error instanceof CertificadoError) return c.json({ error: error.message }, error.status);
  console.error('Error en certificados', error instanceof Error ? error.message : error);
  return c.json({ error: 'No pudimos completar la operación. Intenta nuevamente.' }, 500);
});

function validId(value: string, mensaje = 'Certificado inválido.') {
  const id = Number(value);
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) throw new CertificadoError(mensaje, 400);
  return id;
}
async function jsonBody(c: Context): Promise<Record<string, unknown>> {
  if (!c.req.header('content-type')?.includes('application/json')) throw new CertificadoError('Formato de solicitud inválido.', 400);
  try { const body = await c.req.json(); if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error(); return body; } catch { throw new CertificadoError('Solicitud inválida.', 400); }
}

/* ── Listado, comprobación y configuración ─────────────────────────────── */
certificadoAdminRoutes.get('/admin/certificados', async c => {
  const page = Number(c.req.query('page') ?? '1');
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) throw new CertificadoError('Página inválida.', 400);
  return c.json(await listCertificates(c.env.cafe_cabra_agenda_db, (c.req.query('q') ?? '').trim().slice(0, 120), page));
});

// Comprobación de validez por número. Va antes de /:id para que no se confunda con un id.
certificadoAdminRoutes.get('/admin/certificados/verificar', async c =>
  c.json(await verifyCertificate(c.env.cafe_cabra_agenda_db, (c.req.query('numero') ?? '').slice(0, 60))));

certificadoAdminRoutes.get('/admin/certificados/configuracion', async c => c.json({ envioAutomatico: await envioAutomatico(c.env.cafe_cabra_agenda_db) }));
certificadoAdminRoutes.put('/admin/certificados/configuracion', async c => {
  const body = await jsonBody(c);
  if (typeof body.envioAutomatico !== 'boolean') throw new CertificadoError('Solicitud inválida.', 400);
  await fijarEnvioAutomatico(c.env.cafe_cabra_agenda_db, body.envioAutomatico, c.get('adminId'));
  return c.json({ envioAutomatico: body.envioAutomatico });
});

/* ── Exportaciones ─────────────────────────────────────────────────────── */
const busqueda = (c: Context) => (c.req.query('q') ?? '').trim().slice(0, 120);
certificadoAdminRoutes.get('/admin/certificados/exportar.csv', async c => {
  return new Response(await exportarCsv(c.env.cafe_cabra_agenda_db, busqueda(c)), { headers: {
    'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="certificados.csv"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'X-Max-Rows': String(MAX_CSV),
  } });
});

const MAX_ZIP = 100;
certificadoAdminRoutes.get('/admin/certificados/descargar.zip', async c => {
  const { where, values } = filtroCertificados(busqueda(c));
  const { results } = await c.env.cafe_cabra_agenda_db.prepare(`${SELECT}${where} ORDER BY c.emitido_en DESC, c.id DESC LIMIT ${MAX_ZIP + 1}`).bind(...values).all<CertRow>();
  if (!results.length) throw new CertificadoError('No hay certificados para descargar con este filtro.', 404);
  if (results.length > MAX_ZIP) throw new CertificadoError(`Hay más de ${MAX_ZIP} certificados: filtra por búsqueda para descargarlos en grupos.`, 400);
  const archivos: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const row of results) archivos[`certificado-${row.numero}.pdf`] = [await obtenerPdf(c.env, row), { level: 0 }]; // un PDF ya va comprimido
  return new Response(zipSync(archivos), { headers: {
    'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="certificados.zip"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
  } });
});

/* ── Emisión ───────────────────────────────────────────────────────────── */
certificadoAdminRoutes.post('/admin/certificados/emitir-pendientes', async c => c.json(await emitirTodo(c.env, c.get('adminId'))));

// Estado de una inscripción para el bloque "Certificado" de su detalle.
certificadoAdminRoutes.post('/admin/certificados/reserva/:id/emitir', async c => {
  const hecho = await emitirUno(c.env.cafe_cabra_agenda_db, validId(c.req.param('id'), 'Inscripción inválida.'), c.get('adminId'));
  if (hecho.created) await completarEmision(c.env, [hecho.id]);
  return c.json(await getCertificate(c.env.cafe_cabra_agenda_db, hecho.id), 201);
});
certificadoAdminRoutes.get('/admin/certificados/reserva/:id', async c =>
  c.json((await infoReserva(c.env.cafe_cabra_agenda_db, validId(c.req.param('id'), 'Inscripción inválida.'))).info));

/* ── Envío por correo ──────────────────────────────────────────────────── */
certificadoAdminRoutes.post('/admin/certificados/enviar-pendientes', async c => {
  if (!c.env.RESEND_API_KEY) throw new CertificadoError('El servicio de correo no está configurado.');
  return c.json(await sendPendingCertificateEmails(c.env));
});
certificadoAdminRoutes.post('/admin/certificados/:id/enviar', async c => {
  if (!c.env.RESEND_API_KEY) throw new CertificadoError('El servicio de correo no está configurado.');
  const id = validId(c.req.param('id'));
  const resultado = await sendCertificateEmail(c.env, id, { forzar: true });
  if (resultado === 'ERROR') throw new CertificadoError('No pudimos enviar el correo. Revisa la configuración del servicio e intenta nuevamente.');
  if (resultado === 'OMITIDO') throw new CertificadoError('El certificado se está enviando en este momento. Intenta de nuevo en unos minutos.');
  return c.json(await getCertificate(c.env.cafe_cabra_agenda_db, id));
});

/* ── PDF ──────────────────────────────────────────────────── */
// ?descargar=1 fuerza la descarga; sin él se muestra en el navegador (vista previa).
certificadoAdminRoutes.get('/admin/certificados/:id/pdf', async c => {
  const row = await getCertificateRow(c.env.cafe_cabra_agenda_db, validId(c.req.param('id')));
  return new Response(await obtenerPdf(c.env, row), { headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `${c.req.query('descargar') === '1' ? 'attachment' : 'inline'}; filename="certificado-${row.numero}.pdf"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  } });
});

/* ── Asistencia ────────────────────────────────────────────────────────── */
certificadoAdminRoutes.get('/admin/asistencia/ediciones', async c => c.json(await listAttendanceEditions(c.env.cafe_cabra_agenda_db)));
certificadoAdminRoutes.get('/admin/asistencia/ediciones/:id', async c => c.json(await attendanceDetail(c.env.cafe_cabra_agenda_db, c.req.param('id'))));
certificadoAdminRoutes.post('/admin/asistencia/ediciones/:id', async c => {
  const body = await jsonBody(c);
  const detalle = await saveAttendance(c.env.cafe_cabra_agenda_db, c.req.param('id'), body.marcas, c.get('adminId'));
  await publicarEvento(c.env, { tipo: 'CUPO_CAMBIO', ts: Date.now() });
  return c.json(detalle);
});
// Asistencia de una sola inscripción (desde su detalle).
certificadoAdminRoutes.post('/admin/aprobacion/reservas/:id', async c => {
  const body = await jsonBody(c);
  if (body.aprobo !== true && body.aprobo !== false && body.aprobo !== null) throw new CertificadoError('Solicitud inválida.', 400);
  const id = validId(c.req.param('id'), 'Inscripción inválida.');
  await saveReservaApproval(c.env.cafe_cabra_agenda_db, id, body.aprobo, c.get('adminId'));
  await publicarEvento(c.env, { tipo: 'CUPO_CAMBIO', ts: Date.now() });
  return c.json((await infoReserva(c.env.cafe_cabra_agenda_db, id)).info);
});
certificadoAdminRoutes.post('/admin/asistencia/reservas/:id', async c => {
  const body = await jsonBody(c);
  if (body.asistio !== true && body.asistio !== false && body.asistio !== null) throw new CertificadoError('Solicitud inválida.', 400);
  const id = validId(c.req.param('id'), 'Inscripción inválida.');
  await saveReservaAttendance(c.env.cafe_cabra_agenda_db, id, body.asistio, c.get('adminId'));
  await publicarEvento(c.env, { tipo: 'CUPO_CAMBIO', ts: Date.now() });
  return c.json((await infoReserva(c.env.cafe_cabra_agenda_db, id)).info);
});
