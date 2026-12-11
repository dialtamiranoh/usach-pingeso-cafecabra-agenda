import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { createServer } from 'vite';

// D1 y R2 efímeros con las migraciones reales: no tocan ninguna base ni bucket existente.
const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: 'export default { fetch() { return new Response("ok") } }', d1Databases: { DB: 'test-certificados' }, r2Buckets: { MEDIA: 'test-media' } }));
const server = await createServer({ configFile: 'frontend/vite.config.ts', server: { middlewareMode: true }, appType: 'custom' });
const texto = bytes => new TextDecoder().decode(bytes.slice(0, 5));
const igual = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
try {
  const db = await mf.getD1Database('DB');
  const R2_MEDIA = await mf.getR2Bucket('MEDIA');
  for (const file of (await readdir('backend/migrations')).filter(file => file.endsWith('.sql')).sort()) {
    const sql = await readFile(`backend/migrations/${file}`, 'utf8');
    const sentencias = sql.split('--> statement-breakpoint').filter(part => part.trim());
    if (sentencias.length) await db.batch(sentencias.map(part => db.prepare(part)));
  }
  const svc = await server.ssrLoadModule('/backend/src/services/certificados.ts');
  const asist = await server.ssrLoadModule('/backend/src/services/asistencia.ts');
  const pdf = await server.ssrLoadModule('/backend/src/services/certificado-pdf.ts');
  const archivo = await server.ssrLoadModule('/backend/src/services/certificado-archivo.ts');
  const flujo = await server.ssrLoadModule('/backend/src/services/certificado-flujo.ts');
  const correo = await server.ssrLoadModule('/backend/src/integrations/email/certificado.ts');
  const { certificadoAdminRoutes } = await server.ssrLoadModule('/backend/src/routes/certificados-admin.ts');
  const { certificadoPublicoRoutes, dentroDelLimite } = await server.ssrLoadModule('/backend/src/routes/certificados-publico.ts');
  const { createAuth } = await server.ssrLoadModule('/backend/src/auth/index.ts');
  const env = { cafe_cabra_agenda_db: db, R2_MEDIA, BETTER_AUTH_URL: 'http://localhost:5173', BETTER_AUTH_TRUSTED_ORIGINS: 'http://localhost:5173', BETTER_AUTH_SECRET: 'x'.repeat(40) };

  /* ── Número ─────────────────────────────────────────────────────────── */
  assert.match(svc.generarNumero('2026-12-07'), /^CC20261207[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(svc.fechaChile(new Date('2026-01-01T02:00:00Z')), '2025-12-31', 'Usa la fecha de Chile');
  assert.equal(svc.abreviarNombre('María José Peña Núñez'), 'María J. P. N.');

  /* ── Datos ──────────────────────────────────────────────────────────── */
  await db.prepare("INSERT OR REPLACE INTO tipo_evento (id,nombre,requiere_pago) VALUES (1,'Curso',1)").run();
  await db.prepare("INSERT INTO ubicaciones (id,nombre) VALUES (1,'Sala')").run();
  await db.prepare(`INSERT INTO eventos (id,tipo_evento_id,ubicacion_id,nombre,precio,estado,incluye_certificado) VALUES
    (1,1,1,'Barismo Básico',50000,'ABIERTO',1),(2,1,1,'Sin certificado',50000,'ABIERTO',0),
    (3,1,1,'Curso Intensivo de Espresso y Métodos de Filtrado para Baristas Profesionales',80000,'ABIERTO',1),
    (4,1,1,'Curso Cancelado',1000,'CANCELADO',1)`).run();
  await db.prepare(`INSERT INTO ediciones (id,evento_id,estado) VALUES ('e-pasada',1,'ABIERTO'),('e-futura',1,'ABIERTO'),('e-sin',2,'ABIERTO'),
    ('e-multi',3,'ABIERTO'),('e-canc',4,'ABIERTO')`).run();
  await db.prepare(`INSERT INTO fechas (evento_id,edicion_id,fecha) VALUES (1,'e-pasada','2026-03-10'),(1,'e-futura','2999-01-01'),(2,'e-sin','2026-03-10'),
    (3,'e-multi','2026-03-30'),(3,'e-multi','2026-04-02'),(4,'e-canc','2026-03-10')`).run();
  const reserva = (id, evento, edicion, estado, nombre, correoPor = `c${id}@example.com`) => db.prepare(`INSERT INTO reservas (id,evento_id,edicion_id,codigo,reservado_por_nombre,reservado_por_correo,reservado_para_nombre,estado)
    VALUES (?,?,?,?,?,?,?,?)`).bind(id, evento, edicion, `COD${id}`, 'Contacto', correoPor, nombre, estado).run();
  await reserva(1, 1, 'e-pasada', 'CONFIRMADO', 'María José Peña Núñez');
  await reserva(2, 1, 'e-pasada', 'RESERVADO', 'No pagó');
  await reserva(3, 1, 'e-futura', 'CONFIRMADO', 'Curso aún no ocurre');
  await reserva(4, 2, 'e-sin', 'CONFIRMADO', 'Evento sin certificado');
  await reserva(5, 3, 'e-multi', 'CONFIRMADO', 'Ana Karen Valentina de los Ángeles Rodríguez-Fernández de la Fuente');
  await reserva(6, 4, 'e-canc', 'CONFIRMADO', 'Evento cancelado');
  await reserva(7, 1, null, 'CONFIRMADO', 'Sin edición');
  await reserva(8, 1, 'e-pasada', 'CONFIRMADO', 'Zoë 王 Łukasz');
  await reserva(12, 1, 'e-pasada', 'CONFIRMADO', 'No asistió');
  await reserva(13, 1, 'e-pasada', 'CONFIRMADO', '=HYPERLINK("http://x")');

  // Sesión de administrador real (Better Auth), para probar las rutas completas.
  const auth = createAuth(env, { allowSignUp: true });
  const alta = await auth.api.signUpEmail({ body: { email: 'admin@example.com', password: 'clave-segura-123', name: 'Admin' } });
  const admin = alta.user.id;
  const login = await auth.api.signInEmail({ body: { email: 'admin@example.com', password: 'clave-segura-123' }, asResponse: true });
  const cookie = login.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const llamar = (path, init = {}) => certificadoAdminRoutes.request(path, { ...init, headers: { cookie, origin: 'http://localhost:5173', 'content-type': 'application/json', ...(init.headers ?? {}) } }, env);
  const post = (path, body) => llamar(path, { method: 'POST', body: JSON.stringify(body) });

  /* ── Asistencia ─────────────────────────────────────────────────────── */
  const hoy = new Date('2026-06-01T12:00:00Z');
  assert.equal(await svc.countPending(db, '2026-06-01'), 0, 'Sin asistencia marcada no hay certificados');
  assert.deepEqual((await asist.listAttendanceEditions(db, '2026-06-01')).map(e => [e.id, e.confirmed, e.unmarked]), [['e-multi', 1, 1], ['e-pasada', 4, 4]], 'Solo ediciones iniciadas, con confirmados y evento con certificado');
  await assert.rejects(() => asist.saveAttendance(db, 'e-futura', [{ reservaId: 3, asistio: true }], admin, '2026-06-01'), /no ha comenzado/);
  await assert.rejects(() => asist.saveAttendance(db, 'e-pasada', [{ reservaId: 1, asistio: 'si' }], admin, '2026-06-01'), /inválida/);
  await assert.rejects(() => asist.saveAttendance(db, 'e-pasada', [], admin, '2026-06-01'), /inválida/);
  await asist.saveAttendance(db, 'e-pasada', [{ reservaId: 1, asistio: true }, { reservaId: 8, asistio: true }, { reservaId: 12, asistio: false }, { reservaId: 13, asistio: true }, { reservaId: 2, asistio: true }, { reservaId: 4, asistio: true }], admin, '2026-06-01');
  await asist.saveAttendance(db, 'e-multi', [{ reservaId: 5, asistio: true }], admin, '2026-06-01');
  const filas = Object.fromEntries((await db.prepare('SELECT id, asistio FROM reservas').all()).results.map(r => [r.id, r.asistio]));
  assert.equal(filas[1], 1); assert.equal(filas[12], 0); assert.equal(filas[2], null, 'Una reserva no confirmada no se marca'); assert.equal(filas[4], null, 'Una reserva de otra edición no se marca');
  const detalle = await asist.attendanceDetail(db, 'e-pasada');
  assert.deepEqual(detalle.people.map(p => p.name), ['=HYPERLINK("http://x")', 'María José Peña Núñez', 'No asistió', 'Zoë 王 Łukasz']);
  assert.equal(detalle.edition.attended, 3); assert.equal(detalle.edition.notAttended, 1);

  /* ── Emisión: solo quien asistió, con PDF en R2 y sin correo (interruptor apagado) ─ */
  assert.equal(await svc.countPending(db, '2026-06-01'), 4, 'Confirmados y con asistencia: 1, 8, 13 y 5');
  assert.equal(await svc.countPending(db, '2026-03-10'), 0, 'El día del curso aún no cuenta como completado');
  const enviados = [];
  const sender = async mail => { enviados.push(mail); return `prov-${enviados.length}`; };
  assert.equal(await svc.envioAutomatico(db), false);
  assert.deepEqual(await flujo.emitirTodo(env, null, 100, hoy, sender), { emitidos: 4, pendientes: 0 });
  assert.deepEqual(await flujo.emitirTodo(env, null, 100, hoy, sender), { emitidos: 0, pendientes: 0 }, 'No duplica');
  assert.equal(enviados.length, 0, 'Con el interruptor apagado no se envía nada');
  const { results: certs } = await db.prepare('SELECT * FROM certificados ORDER BY id').all();
  assert.deepEqual(certs.map(c => c.reserva_id), [1, 5, 8, 13]);
  for (const c of certs) {
    assert.match(c.numero, /^CC20260601[A-HJ-NP-Z2-9]{6}$/);
    assert.equal(c.correo_estado, 'PENDIENTE');
    assert.equal(c.pdf_clave, `certificados/${c.numero}.pdf`, 'El PDF queda guardado en R2');
    assert.ok(await R2_MEDIA.head(c.pdf_clave));
  }
  assert.equal(new Set(certs.map(c => c.numero)).size, 4);
  assert.equal(certs[0].emitido_por, null);

  // El PDF guardado no cambia aunque cambie el evento o el diseño/URL
  const c1 = await svc.getCertificateRow(db, certs[0].id);
  const original = new Uint8Array(await (await R2_MEDIA.get(c1.pdfKey)).arrayBuffer());
  assert.equal(texto(original), '%PDF-');
  await db.prepare("UPDATE eventos SET nombre='Renombrado' WHERE id=1").run();
  const otroEntorno = { ...env, BETTER_AUTH_URL: 'https://otro.example.com' };
  assert.ok(igual(await archivo.obtenerPdf(otroEntorno, c1), original), 'Se entrega el PDF guardado, no uno nuevo');
  assert.ok(!igual(await pdf.renderCertificadoPdf(svc.toItem(c1), archivo.urlVerificacion(otroEntorno, c1.numero)), original), 'Un PDF regenerado con otra URL sí sería distinto');
  assert.equal((await svc.getCertificateRow(db, c1.id)).course, 'Barismo Básico');

  // PDF que no quedó guardado al emitir: se genera y guarda en la primera descarga
  await db.prepare('UPDATE certificados SET pdf_clave=NULL WHERE id=?').bind(certs[2].id).run(); await R2_MEDIA.delete(certs[2].pdf_clave);
  const viejo = await svc.getCertificateRow(db, certs[2].id);
  assert.equal(texto(await archivo.obtenerPdf(env, viejo)), '%PDF-');
  assert.ok(await R2_MEDIA.head(certs[2].pdf_clave), 'Se guardó al descargarlo');

  /* ── Correo ─────────────────────────────────────────────────────────── */
  assert.equal(await correo.sendCertificateEmail(env, certs[0].id), 'OMITIDO', 'Sin clave de Resend ni sender de prueba no se envía');
  assert.equal(await correo.sendCertificateEmail(env, certs[0].id, { testSender: sender }), 'ENVIADO');
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].to, 'c1@example.com'); assert.equal(enviados[0].filename, `certificado-${certs[0].numero}.pdf`);
  assert.equal(texto(enviados[0].pdf), '%PDF-'); assert.match(enviados[0].text, new RegExp(`localhost:5173/verificar/${certs[0].numero}`));
  assert.match(enviados[0].html, /Barismo Básico/); assert.ok(!enviados[0].html.includes('<script'));
  assert.equal(await correo.sendCertificateEmail(env, certs[0].id, { testSender: sender }), 'OMITIDO', 'No reenvía uno ya enviado');
  assert.equal(await correo.sendCertificateEmail(env, certs[0].id, { forzar: true, testSender: sender }), 'ENVIADO', 'Reenvío manual');
  assert.equal(enviados.length, 2);
  assert.notEqual(enviados[0].key, enviados[1].key, 'Cada intento lleva su propia clave de idempotencia');
  // Envío automático: se activa y los pendientes salen; un fallo queda como ERROR y se reintenta
  await svc.fijarEnvioAutomatico(db, true, admin);
  assert.equal(await svc.envioAutomatico(db), true);
  let falla = true;
  const inestable = async mail => { if (falla) throw new Error('caído'); return sender(mail); };
  const antes = enviados.length;
  const r1 = await correo.sendPendingCertificateEmails(env, 20, inestable);
  assert.deepEqual(r1, { enviados: 0, errores: 3, pendientes: 3 });
  assert.equal((await svc.getCertificateRow(db, certs[1].id)).emailStatus, 'ERROR');
  falla = false;
  const r2 = await correo.sendPendingCertificateEmails(env, 20, inestable);
  assert.deepEqual(r2, { enviados: 3, errores: 0, pendientes: 0 });
  assert.equal(enviados.length, antes + 3);
  // Los certificados nuevos salen solos al emitirse
  await reserva(14, 1, 'e-pasada', 'CONFIRMADO', 'Nuevo Asistente');
  await asist.saveAttendance(db, 'e-pasada', [{ reservaId: 14, asistio: true }], admin, '2026-06-01');
  const n0 = enviados.length;
  assert.deepEqual(await flujo.emitirTodo(env, null, 100, hoy, sender), { emitidos: 1, pendientes: 0 });
  assert.equal(enviados.length, n0 + 1, 'Con el interruptor activo se envía al emitir');
  assert.equal(enviados.at(-1).to, 'c14@example.com');

  /* ── Verificación pública ───────────────────────────────────────────── */
  const numero = certs[0].numero;
  assert.equal((await svc.verifyCertificate(db, numero)).result, 'VALIDO');
  assert.equal((await svc.verifyCertificate(db, `  ${numero.toLowerCase()} `)).result, 'VALIDO', 'Tolera minúsculas y espacios');
  assert.equal((await svc.verifyCertificate(db, numero.slice(0, -1) + (numero.endsWith('A') ? 'B' : 'A'))).result, 'NO_ENCONTRADO');
  assert.equal((await svc.verifyCertificate(db, 'hola')).result, 'FORMATO_INVALIDO');
  assert.equal((await svc.verifyCertificate(db, "' OR 1=1 --")).result, 'FORMATO_INVALIDO');
  const publico = await certificadoPublicoRoutes.request(`/certificados/verificar/${numero}`, { headers: { 'cf-connecting-ip': '1.1.1.1' } }, env);
  assert.equal(publico.status, 200); assert.equal(publico.headers.get('cache-control'), 'no-store');
  const cuerpo = await publico.json();
  assert.deepEqual(cuerpo, { result: 'VALIDO', numero, course: 'Barismo Básico', dateText: '10 de marzo de 2026', attendee: 'María J. P. N.', issuedAt: cuerpo.issuedAt });
  for (const secreto of ['Peña', 'Núñez', 'c1@example.com', 'COD1']) assert.ok(!JSON.stringify(cuerpo).includes(secreto), `La página pública no expone ${secreto}`);
  assert.deepEqual(await (await certificadoPublicoRoutes.request('/certificados/verificar/NOEXISTE12345', { headers: { 'cf-connecting-ip': '1.1.1.1' } }, env)).json(), { result: 'NO_ENCONTRADO' });
  // Límite por IP: 30 por minuto, luego 429; otra IP no se ve afectada; la ventana se renueva
  let ultimo = 200;
  for (let i = 0; i < 40; i++) ultimo = (await certificadoPublicoRoutes.request('/certificados/verificar/ABCDEFGH', { headers: { 'cf-connecting-ip': '9.9.9.9' } }, env)).status;
  assert.equal(ultimo, 429);
  assert.equal((await certificadoPublicoRoutes.request('/certificados/verificar/ABCDEFGH', { headers: { 'cf-connecting-ip': '8.8.8.8' } }, env)).status, 200);
  assert.equal(await dentroDelLimite(db, '9.9.9.9', Date.now() + 61_000), true, 'La ventana se renueva');

  /* ── PDF guardado y asistencia bloqueada ─────────────────────────────── */
  const id = certs[0].id;
  const fila0 = await svc.getCertificateRow(db, id);
  assert.ok(igual(await archivo.obtenerPdf(env, fila0), original), 'El PDF entregado es el guardado');
  assert.equal((await svc.verifyCertificate(db, numero)).result, 'VALIDO');
  await assert.rejects(() => asist.saveAttendance(db, 'e-pasada', [{ reservaId: 8, asistio: false }], admin, '2026-06-01'), /ya tienen certificado/, 'No se quita la asistencia a quien tiene certificado');
  assert.equal((await svc.emitirPendientes(db, null, 100, hoy)).emitidos, 0, 'No se vuelve a emitir');
  const listaSvc = await svc.listCertificates(db, '', 1, '2026-06-01');
  assert.equal(listaSvc.emailsTotal, listaSvc.total); assert.equal(typeof listaSvc.emailsSent, 'number');

  /* ── Tabla de inscritos: asistencia y certificado en la misma fila ──── */
  const decisiones = await server.ssrLoadModule('/backend/src/services/reservation-decisions.ts');
  await reserva(20, 1, 'e-pasada', 'CONFIRMADO', 'Fila uno');
  let celdas = await svc.celdasCertificado(db, [20, 2, 3, 4, 7], '2026-06-01');
  assert.deepEqual(celdas.get(20), { eligible: true, attended: null, hasTest: false, approved: null, started: true, finished: true, certificate: null });
  assert.equal(celdas.get(2).eligible, false, 'Una inscripción sin confirmar no muestra acciones');
  assert.equal(celdas.get(4).eligible, false, 'Un evento sin certificado no muestra acciones');
  assert.equal(celdas.get(3).started, false, 'Un curso futuro aún no permite asistencia');
  await assert.rejects(() => svc.emitirUno(db, 20, admin, hoy), /marca que la persona asistió/);
  assert.equal((await post('/admin/asistencia/reservas/20', { asistio: true })).status, 200);
  const fila = (await decisiones.listEnrollments(db, 'CONFIRMADO', 'Fila uno', 1)).items[0];
  assert.deepEqual([fila.certificateCell.attended, fila.certificateCell.certificate], [true, null]);
  await assert.rejects(() => svc.emitirUno(db, 3, admin, hoy), /no puede recibir certificado|aún no termina|marca que/);
  const unico = await post('/admin/certificados/reserva/20/emitir', {});
  assert.equal(unico.status, 201); const unicoCert = await unico.json();
  assert.match(unicoCert.numero, /^CC\d{8}[A-HJ-NP-Z2-9]{6}$/);
  assert.ok(await R2_MEDIA.head(`certificados/${unicoCert.numero}.pdf`), 'También guarda el PDF en R2');
  assert.equal((await post('/admin/certificados/reserva/20/emitir', {})).status, 409, 'No duplica');
  assert.equal((await decisiones.listEnrollments(db, 'CONFIRMADO', 'Fila uno', 1)).items[0].certificateCell.certificate.numero, unicoCert.numero);
  assert.equal((await certificadoAdminRoutes.request('/admin/certificados/reserva/20/emitir', { method: 'POST' }, env)).status, 401);

  /* ── CSV y ZIP por las rutas reales (con sesión) ────────────────────── */
  const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await (await llamar('/admin/certificados/exportar.csv')).arrayBuffer());
  assert.ok(csv.startsWith('﻿"Número"'), 'Lleva BOM para abrirse bien en Excel');
  assert.ok(csv.includes(`"${numero}"`));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")"`), 'Neutraliza fórmulas en el CSV');
  assert.equal(csv.trim().split('\r\n').length, 1 + 6, 'Cabecera + 6 certificados');
  const zipRes = await llamar('/admin/certificados/descargar.zip');
  assert.equal(zipRes.status, 200); assert.equal(zipRes.headers.get('content-type'), 'application/zip');
  const zip = unzipSync(new Uint8Array(await zipRes.arrayBuffer()));
  assert.equal(Object.keys(zip).length, 6);
  for (const [nombre, bytes] of Object.entries(zip)) { assert.match(nombre, /^certificado-[A-Z0-9]+\.pdf$/); assert.equal(texto(bytes), '%PDF-'); }
  assert.equal((await llamar('/admin/certificados/descargar.zip?q=zzzzzz')).status, 404);

  /* ── Rutas con sesión ───────────────────────────────────────────────── */
  const lista = await (await llamar('/admin/certificados')).json();
  assert.equal(lista.total, 6); assert.equal(lista.autoEmail, true); assert.equal(lista.pending, 0);
  assert.equal((await (await llamar('/admin/certificados?q=maría')).json()).total, 1);
  assert.equal((await (await llamar('/admin/certificados?q=c14@example')).json()).total, 1, 'Busca también por correo');
  const pdfRes = await llamar(`/admin/certificados/${id}/pdf?descargar=1`);
  assert.equal(pdfRes.status, 200); assert.match(pdfRes.headers.get('content-disposition'), /^attachment; filename="certificado-/);
  assert.equal((await (await llamar('/admin/certificados/reserva/abc')).json()).error, 'Inscripción inválida.');
  assert.equal((await (await post('/admin/asistencia/reservas/12', { asistio: true })).json()).attended, true);
  assert.equal((await post('/admin/asistencia/reservas/12', { asistio: 'x' })).status, 400);
  assert.equal((await (await post('/admin/asistencia/ediciones/e-pasada', { marcas: [{ reservaId: 12, asistio: null }] })).json()).people.find(p => p.reservaId === 12).attended, null);
  assert.equal((await (await llamar('/admin/asistencia/ediciones')).json()).length, 2);
  assert.equal((await post('/admin/asistencia/ediciones/e-futura', { marcas: [{ reservaId: 3, asistio: true }] })).status, 409, 'No se marca asistencia de un curso que no comenzó');
  assert.equal((await llamar('/admin/certificados/configuracion', { method: 'PUT', body: JSON.stringify({ envioAutomatico: false }) })).status, 200);
  assert.equal((await (await llamar('/admin/certificados/configuracion')).json()).envioAutomatico, false);
  assert.equal((await llamar('/admin/certificados/configuracion', { method: 'PUT', body: JSON.stringify({ envioAutomatico: 'si' }) })).status, 400);
  assert.equal((await llamar(`/admin/certificados/${id}/enviar`, { method: 'POST', body: '{}' })).status, 409, 'Sin RESEND_API_KEY no se simula el envío');
  assert.equal((await llamar('/admin/certificados/emitir-pendientes', { method: 'POST', body: '{}' })).status, 200);
  assert.equal((await llamar('/admin/certificados/emitir-pendientes', { method: 'POST', body: 'x'.repeat(3000) })).status, 413);

  /* ── Cursos con prueba: asistir y aprobar ───────────────────────────── */
  await db.prepare("INSERT INTO eventos (id,tipo_evento_id,ubicacion_id,nombre,precio,estado,incluye_certificado,tiene_prueba) VALUES (5,1,1,'Curso con prueba',50000,'ABIERTO',1,1)").run();
  await db.prepare("INSERT INTO ediciones (id,evento_id,estado) VALUES ('e-prueba',5,'ABIERTO')").run();
  await db.prepare("INSERT INTO fechas (evento_id,edicion_id,fecha) VALUES (5,'e-prueba','2026-03-10')").run();
  await reserva(30, 5, 'e-prueba', 'CONFIRMADO', 'Anaís Prueba'); await reserva(31, 5, 'e-prueba', 'CONFIRMADO', 'Beto Reprobado'); await reserva(32, 5, 'e-prueba', 'CONFIRMADO', 'Carla Sin Nota');
  for (const rid of [30, 31, 32]) assert.equal((await post(`/admin/asistencia/reservas/${rid}`, { asistio: true })).status, 200);
  assert.equal((await post('/admin/aprobacion/reservas/20', { aprobo: true })).status, 409, 'Un curso sin prueba no se aprueba');
  assert.equal((await post('/admin/aprobacion/reservas/30', { aprobo: 'si' })).status, 400);
  assert.equal((await post('/admin/aprobacion/reservas/30', { aprobo: true })).status, 200);
  assert.equal((await post('/admin/aprobacion/reservas/31', { aprobo: false })).status, 200);
  const celdaPrueba = (await svc.celdasCertificado(db, [30, 31, 32, 1], '2026-06-01'));
  assert.deepEqual([celdaPrueba.get(30).hasTest, celdaPrueba.get(30).approved, celdaPrueba.get(31).approved, celdaPrueba.get(32).approved, celdaPrueba.get(1).hasTest], [true, true, false, null, false]);
  assert.equal(await svc.countPending(db, '2026-06-01'), 1, 'Solo quien asistió y aprobó queda pendiente');
  await assert.rejects(() => svc.emitirUno(db, 31, admin, hoy), /aprobó la prueba/);
  await assert.rejects(() => svc.emitirUno(db, 32, admin, hoy), /aprobó la prueba/);
  assert.equal((await svc.emitirPendientes(db, null, 100, hoy)).emitidos, 1);
  assert.equal((await post('/admin/aprobacion/reservas/30', { aprobo: false })).status, 409, 'Con certificado no se cambia la aprobación');
  assert.equal((await post('/admin/aprobacion/reservas/31', { aprobo: true })).status, 200);
  assert.equal((await post('/admin/certificados/reserva/31/emitir', {})).status, 201);

  /* ── Búsqueda: sin tildes ni mayúsculas y por fechas ─────────────────── */
  const total = async q => (await svc.listCertificates(db, q, 1, '2026-06-01')).total;
  for (const q of ['anais', 'Anaís', 'ANAIS', 'anaís', '  ANAÍS ']) assert.equal(await total(q), 1, `Busca "${q}"`);
  assert.equal(await total('nunez'), 1); assert.equal(await total('PEÑA'), 1); assert.equal(await total('nunez pena'), 0, 'Busca el texto tal cual, no por palabras sueltas');
  assert.equal(await total('zzzzz'), 0); assert.equal(await total(''), await total('   '));
  const todos = (await db.prepare('SELECT COUNT(*) AS n FROM certificados').first()).n;
  const delCurso = (await db.prepare("SELECT COUNT(*) AS n FROM certificados WHERE fecha_inicio='2026-03-10'").first()).n;
  for (const q of ['2026-03-10', '10/03/2026', '10-03-2026', '10.03.2026', '10/3/2026']) assert.equal(await total(q), delCurso, `Fecha del curso "${q}"`);
  assert.equal(await total('2026-03'), delCurso + (await db.prepare("SELECT COUNT(*) AS n FROM certificados WHERE fecha_inicio LIKE '2026-03%' AND fecha_inicio<>'2026-03-10'").first()).n);
  const hoyChile = svc.fechaChile(); const [aa, mm, dd] = hoyChile.split('-');
  assert.equal(await total(`${dd}/${mm}/${aa}`), todos, 'Busca por la fecha de emisión');
  assert.equal(await total('31/02/2026'), 0, 'Una fecha imposible no encuentra nada');
  const csvFiltrado = await (await llamar('/admin/certificados/exportar.csv?q=ANAIS')).arrayBuffer();
  assert.equal(new TextDecoder().decode(csvFiltrado).trim().split('\r\n').length, 2, 'El CSV usa la misma búsqueda');

  /* ── Acceso protegido ───────────────────────────────────────────────── */
  const sinSesion = [['GET', '/admin/certificados'], ['GET', '/admin/certificados/verificar?numero=x'], ['GET', '/admin/certificados/1/pdf'], ['GET', '/admin/certificados/exportar.csv'],
    ['GET', '/admin/certificados/descargar.zip'], ['GET', '/admin/certificados/reserva/1'], ['GET', '/admin/asistencia/ediciones'], ['GET', '/admin/asistencia/ediciones/e-pasada'],
    ['POST', '/admin/certificados/emitir-pendientes'], ['POST', '/admin/certificados/1/enviar'],
    ['POST', '/admin/asistencia/ediciones/e-pasada'], ['POST', '/admin/asistencia/reservas/1'], ['POST', '/admin/aprobacion/reservas/1'], ['PUT', '/admin/certificados/configuracion']];
  for (const [method, path] of sinSesion) assert.equal((await certificadoAdminRoutes.request(path, { method }, env)).status, 401, `${method} ${path}`);
  assert.equal((await certificadoAdminRoutes.request('/admin/certificados/emitir-pendientes', { method: 'POST', headers: { cookie, origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' }, env)).status, 403, 'Origen ajeno');

  // Muestras para revisar a ojo
  const lindo = svc.toItem(await svc.getCertificateRow(db, certs[1].id));
  await writeFile('/tmp/muestra-largo.pdf', await pdf.renderCertificadoPdf(lindo, archivo.urlVerificacion(env, lindo.numero)));
  await writeFile('/tmp/muestra.pdf', await archivo.obtenerPdf(env, await svc.getCertificateRow(db, certs[2].id)));
  console.log('OK: número, prueba y aprobación, búsqueda sin tildes y por fechas, asistencia, emisión solo a asistentes, emisión por inscripción, PDF en R2 inmutable, correo, verificación pública con límite, CSV, ZIP y acceso protegido.');
} finally { await server.close(); await mf.dispose(); }
