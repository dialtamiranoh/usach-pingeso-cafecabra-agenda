import type { AgendaHub } from '../realtime/AgendaHub';

export type AppBindings = CloudflareEnv & {
  R2_MEDIA: R2Bucket;
  RESEND_API_KEY?: string;
  BETTER_AUTH_SECRET?: string;
  
  // Token de un solo uso para sembrar el primer administrador (endpoint bootstrap).
  ADMIN_BOOTSTRAP_TOKEN?: string;

  // Hub de tiempo real (Durable Object).
  AGENDA_HUB: DurableObjectNamespace<AgendaHub>;

  // Bucket donde se guardan los comprobantes de pago recibidos (para conciliación y revisión).
  R2_PAGOS: R2Bucket;

  // Workers AI, para el OCR de los pantallazos de transferencia.
  AI: Ai;

  // Token compartido con el Worker puente de correo; protege el endpoint /api/email/pagos.
  PAGOS_WEBHOOK_TOKEN?: string;
  
};


