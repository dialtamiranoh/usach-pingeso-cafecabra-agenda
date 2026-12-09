import type { AppBindings } from '../config/bindings';
import { emitirPendientes, envioAutomatico, getCertificateRow } from './certificados';
import { guardarPdf } from './certificado-archivo';
import { sendCertificateEmail, sendPendingCertificateEmails, type CertificateEmailSender } from '../integrations/email/certificado';

// Después de crear certificados: guarda su PDF en R2 y, si el envío automático está activado, los envía.
// Un fallo del PDF o del correo no deshace la emisión: el certificado existe y se reintenta después.
export async function completarEmision(env: AppBindings, ids: number[], testSender?: CertificateEmailSender): Promise<void> {
  const db = env.cafe_cabra_agenda_db;
  const auto = await envioAutomatico(db);
  for (const id of ids) {
    try { await guardarPdf(env, await getCertificateRow(db, id)); } catch (error) { console.error('No se pudo guardar el PDF', error instanceof Error ? error.message : error); }
    if (auto) await sendCertificateEmail(env, id, { testSender }).catch(error => console.error('Error al enviar certificado', error instanceof Error ? error.message : error));
  }
}

// Emite los pendientes, guarda sus PDF y envía correos si corresponde. Lo usan el cron y el botón del panel.
export async function emitirTodo(env: AppBindings, actor: string | null, limite = 100, ahora = new Date(), testSender?: CertificateEmailSender) {
  const db = env.cafe_cabra_agenda_db;
  const r = await emitirPendientes(db, actor, limite, ahora);
  await completarEmision(env, r.ids, testSender);
  // Con el envío automático activo, también se reintentan los que quedaron pendientes o con error.
  if (await envioAutomatico(db)) await sendPendingCertificateEmails(env, 20, testSender);
  return { emitidos: r.emitidos, pendientes: r.pendientes };
}
