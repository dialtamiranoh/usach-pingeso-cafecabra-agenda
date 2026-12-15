import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createDb } from "../db";
import { user, session, account, verification, rateLimit } from "../db/schema";
import type { AppBindings } from "../config/bindings";
import { sendPasswordResetEmail } from "../integrations/email/password-reset";

// allowSignUp solo se activa para el alta controlada de administradores (endpoint bootstrap).
// El registro público queda deshabilitado: nadie puede auto-crearse una cuenta.
export function createAuth(env: AppBindings, opts: { allowSignUp?: boolean } = {}) {
  if (!env.BETTER_AUTH_SECRET) throw new Error("Falta configurar BETTER_AUTH_SECRET");
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.BETTER_AUTH_TRUSTED_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean),
    database: drizzleAdapter(createDb(env.cafe_cabra_agenda_db), {
      provider: "sqlite",
      schema: { user, session, account, verification, rateLimit },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: !opts.allowSignUp,
      minPasswordLength: 8,
      // Recuperación por correo. El token lo genera Better Auth (vence en 1 hora) y solo se
      // envía si el correo pertenece a un usuario ya registrado; el registro público sigue
      // deshabilitado, por lo que solo un admin existente puede recibir el enlace.
      sendResetPassword: async ({ user, url }) => {
        if (!env.RESEND_API_KEY) {
          console.error("Falta RESEND_API_KEY: no se pudo enviar el correo de recuperación");
          return;
        }
        // El correo de login (user.email) puede ser solo un identificador sin buzón real, así que
        // el enlace se envía al correo del administrador configurado en Configuración; si no está
        // definido, se usa el de login como respaldo.
        const cfg = await env.cafe_cabra_agenda_db
          .prepare("SELECT valor FROM configuracion WHERE clave='notificaciones:admin_email'")
          .first<{ valor: string | null }>();
        const destino = (cfg?.valor ?? "").trim() || user.email;
        try {
          await sendPasswordResetEmail(env.RESEND_API_KEY, destino, url);
        } catch (e) {
          console.error("Error enviando recuperación a", destino, e instanceof Error ? e.message : e);
          throw e;
        }
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, storage: "database" },
    // Cloudflare establece este encabezado; no se confía en X-Forwarded-For del cliente.
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
  });
}

export type Auth = ReturnType<typeof createAuth>;