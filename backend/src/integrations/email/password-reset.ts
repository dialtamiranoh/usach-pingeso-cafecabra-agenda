import { Resend } from 'resend';
import { REMITENTE, asunto, layout, encabezado, callout, signoffAdmin } from './plantilla';

// Correo de recuperación de contraseña para administradores. Reusa la plantilla de marca
// (layout, encabezado, callout) para mantener el mismo estilo del resto de notificaciones.
export async function sendPasswordResetEmail(apiKey: string, to: string, url: string): Promise<void> {
  const resend = new Resend(apiKey);
  const body = `${encabezado('Recupera tu contraseña 🔑',
    'Recibimos una solicitud para restablecer la contraseña de tu cuenta de administrador. Usa el botón para crear una nueva. Si no fuiste tú, puedes ignorar este correo sin problema.')}
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;"><tr><td align="center">
      <a href="${url}" style="display:inline-block;background:#111111;color:#ffffff;font-size:14px;font-weight:500;text-decoration:none;padding:14px 32px;border-radius:8px;">Restablecer contraseña</a>
    </td></tr></table>
    ${callout('Este enlace vence en 1 hora y solo puede usarse una vez. Si el botón no funciona, copia y pega esta dirección en tu navegador:<br><span style="color:#111111;word-break:break-all;">' + url + '</span>')}
    ${signoffAdmin}`;
  const { data, error } = await resend.emails.send({
    from: REMITENTE,
    to: [to],
    subject: asunto('Recupera tu contraseña'),
    html: layout(body),
  });
  if (error || !data?.id) {
    console.error('Resend rechazó el correo de recuperación', JSON.stringify(error));
    throw new Error('El proveedor no aceptó el correo de recuperación');
  }
}