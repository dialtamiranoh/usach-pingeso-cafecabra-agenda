import type { AppBindings } from '../config/bindings';
import { renderCertificadoPdf } from './certificado-pdf';
import { toItem, type CertRow } from './certificados';

// El PDF se guarda en R2_MEDIA (un bucket por ambiente) al emitir el certificado, de modo que no
// cambie aunque después se cambie el diseño. R2_MEDIA solo sirve imágenes de la biblioteca por id:
// la carpeta certificados/ no se expone públicamente.
export const claveR2 = (numero: string) => `certificados/${numero}.pdf`;
export const urlVerificacion = (env: AppBindings, numero: string) => `${String(env.URL_PUBLICA_CERTIFICADOS || env.BETTER_AUTH_URL).replace(/\/+$/, '')}/verificar/${numero}`;

async function render(env: AppBindings, row: CertRow) {
  return renderCertificadoPdf(toItem(row), urlVerificacion(env, row.numero));
}

// Guarda el PDF si todavía no existe en R2 (nunca sobrescribe uno guardado).
export async function guardarPdf(env: AppBindings, row: CertRow, bytes?: Uint8Array): Promise<boolean> {
  if (!env.R2_MEDIA) return false;
  const key = claveR2(row.numero);
  if (!(await env.R2_MEDIA.head(key))) await env.R2_MEDIA.put(key, bytes ?? await render(env, row), { httpMetadata: { contentType: 'application/pdf' } });
  await env.cafe_cabra_agenda_db.prepare('UPDATE certificados SET pdf_clave=? WHERE id=? AND pdf_clave IS NULL').bind(key, row.id).run();
  return true;
}

// Devuelve el PDF guardado; si no está (por ejemplo, si falló el guardado al emitir), lo genera y lo guarda en ese momento.
export async function obtenerPdf(env: AppBindings, row: CertRow): Promise<Uint8Array> {
  let bytes: Uint8Array | null = null;
  if (env.R2_MEDIA && row.pdfKey) {
    const objeto = await env.R2_MEDIA.get(row.pdfKey);
    if (objeto) bytes = new Uint8Array(await objeto.arrayBuffer());
  }
  if (!bytes) {
    bytes = await render(env, row);
    try { await guardarPdf(env, row, bytes); } catch (error) { console.error('No se pudo guardar el PDF del certificado', error instanceof Error ? error.message : error); }
  }
  return bytes;
}
