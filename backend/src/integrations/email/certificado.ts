import { Resend } from 'resend';
import { REMITENTE, esc, layout, encabezado, dataCard, callout, signoffCliente, asunto } from './plantilla';
import type { AppBindings } from '../../config/bindings';
import { crearNotificacionD1 } from '../../services/notificaciones';
import { getCertificateRow, toItem } from '../../services/certificados';
import { obtenerPdf, urlVerificacion } from '../../services/certificado-archivo';

export type CertificateMail = { to: string; subject: string; text: string; html: string; filename: string; pdf: Uint8Array; key: string };
export type CertificateEmailSender = (mail: CertificateMail) => Promise<string>;

function base64(bytes: Uint8Array): string {
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binario);
}

// Envía el certificado (PDF adjunto) al correo de contacto de la inscripción. Idempotente por intento y
// seguro ante dos envíos simultáneos: el estado ENVIANDO se reclama con un UPDATE condicionado.
// `forzar` permite reenviar uno ya enviado. Sin clave de Resend no se simula el envío: queda pendiente.
export async function sendCertificateEmail(env: AppBindings, id: number, opciones: { forzar?: boolean; testSender?: CertificateEmailSender } = {}): Promise<'ENVIADO' | 'ERROR' | 'OMITIDO'> {
  if (!env.RESEND_API_KEY && !opciones.testSender) return 'OMITIDO';
  const db = env.cafe_cabra_agenda_db;
  const reclamado = await db.prepare(`UPDATE certificados SET correo_estado='ENVIANDO', correo_bloqueado_en=unixepoch(), correo_intentos=correo_intentos+1
    WHERE id=? AND (correo_estado IN ('PENDIENTE','ERROR') ${opciones.forzar ? "OR correo_estado='ENVIADO'" : ''} OR (correo_estado='ENVIANDO' AND correo_bloqueado_en<unixepoch()-300))
    RETURNING correo_intentos AS intentos`).bind(id).first<{ intentos: number }>();
  if (!reclamado) return 'OMITIDO';
  const row = await getCertificateRow(db, id);
  try {
    if (!row.email) throw new Error('La inscripción no tiene correo');
    const cert = toItem(row), url = urlVerificacion(env, cert.numero);
    const html = layout(`${encabezado(`¡Felicitaciones, ${esc(cert.attendee)}! 🐐`, `Completaste <strong style="color:#111111;">${esc(cert.course)}</strong> y adjuntamos tu certificado de participación en PDF.`)}
      ${dataCard('Tu certificado', [['Participante', cert.attendee], ['Curso', cert.course], ['Fecha', cert.dateText], ['Número', cert.numero]])}
      ${callout(`Cualquier persona puede comprobar que es auténtico en <a href="${esc(url)}" style="color:#111111;">${esc(url)}</a>.`)}${signoffCliente}`);
    const text = `¡Felicitaciones, ${cert.attendee}!\n\nCompletaste ${cert.course} (${cert.dateText}). Adjuntamos tu certificado de participación.\n\nNúmero de certificado: ${cert.numero}\nComprobar validez: ${url}\n\nCafé Cabra Escuela`;
    const pdf = await obtenerPdf(env, row);
    const sender: CertificateEmailSender = opciones.testSender ?? (async mail => {
      const r = await new Resend(env.RESEND_API_KEY).emails.send({ from: REMITENTE, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html,
        attachments: [{ filename: mail.filename, content: base64(mail.pdf) }] }, { idempotencyKey: mail.key });
      if (r.error || !r.data?.id) throw new Error('El proveedor no aceptó el correo');
      return r.data.id;
    });
    const proveedor = await sender({ to: row.email, subject: asunto(`Tu certificado: ${cert.course}`), text, html, filename: `certificado-${cert.numero}.pdf`, pdf, key: `certificado-${id}-${reclamado.intentos}` });
    await db.prepare("UPDATE certificados SET correo_estado='ENVIADO', correo_enviado_en=unixepoch(), correo_proveedor_id=?, correo_bloqueado_en=NULL WHERE id=? AND correo_intentos=? AND correo_estado='ENVIANDO'").bind(proveedor, id, reclamado.intentos).run();
    return 'ENVIADO';
  } catch (error) {
    await db.prepare("UPDATE certificados SET correo_estado='ERROR', correo_bloqueado_en=NULL WHERE id=? AND correo_intentos=? AND correo_estado='ENVIANDO'").bind(id, reclamado.intentos).run();
    console.error('No se pudo enviar el certificado por correo', error instanceof Error ? error.message : error);
    await crearNotificacionD1(db, 'CORREO_FALLIDO', `No se pudo enviar el certificado ${row.numero} a ${row.email ?? 'sin correo'}`);
    return 'ERROR';
  }
}

// Envía los pendientes (y los que fallaron, hasta 5 intentos). Máximo `limite` por llamada.
export async function sendPendingCertificateEmails(env: AppBindings, limite = 20, testSender?: CertificateEmailSender) {
  const { results } = await env.cafe_cabra_agenda_db.prepare(`SELECT id FROM certificados WHERE correo_intentos<5
    AND (correo_estado IN ('PENDIENTE','ERROR') OR (correo_estado='ENVIANDO' AND correo_bloqueado_en<unixepoch()-300)) ORDER BY id LIMIT ?`).bind(limite).all<{ id: number }>();
  let enviados = 0, errores = 0;
  for (const { id } of results) { const r = await sendCertificateEmail(env, id, { testSender }); if (r === 'ENVIADO') enviados++; else if (r === 'ERROR') errores++; }
  const resto = await env.cafe_cabra_agenda_db.prepare("SELECT COUNT(*) AS n FROM certificados WHERE correo_intentos<5 AND correo_estado IN ('PENDIENTE','ERROR')").first<{ n: number }>();
  return { enviados, errores, pendientes: resto?.n ?? 0 };
}
