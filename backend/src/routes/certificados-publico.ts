import { Hono } from 'hono';
import type { AppBindings } from '../config/bindings';
import { verifyPublic } from '../services/certificados';

// Verificación pública (sin sesión): quien recibe un certificado, o escanea su QR, comprueba que es
// auténtico. Solo devuelve datos mínimos (curso, fecha y el nombre abreviado) y limita las consultas
// por IP para que no se pueda recorrer la lista de números.
export const certificadoPublicoRoutes = new Hono<{ Bindings: AppBindings }>();
const VENTANA_MS = 60_000, MAX_POR_VENTANA = 30;

// Ventana fija por IP sobre la tabla rateLimit (la misma que usa Better Auth), con un solo UPDATE atómico.
export async function dentroDelLimite(db: D1Database, ip: string, ahora = Date.now()): Promise<boolean> {
  const key = `cert-verify:${ip}`;
  const fila = await db.prepare(`INSERT INTO rateLimit (id, key, count, last_request) VALUES (?1, ?1, 1, ?2)
    ON CONFLICT(id) DO UPDATE SET count = CASE WHEN ?2 - last_request > ?3 THEN 1 ELSE count + 1 END,
      last_request = CASE WHEN ?2 - last_request > ?3 THEN ?2 ELSE last_request END
    RETURNING count`).bind(key, ahora, VENTANA_MS).first<{ count: number }>();
  return (fila?.count ?? 1) <= MAX_POR_VENTANA;
}

certificadoPublicoRoutes.get('/certificados/verificar/:numero', async c => {
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  if (!(await dentroDelLimite(c.env.cafe_cabra_agenda_db, ip))) {
    return c.json({ error: 'Demasiadas consultas. Intenta nuevamente en un minuto.' }, 429, { ...headers, 'Retry-After': '60' });
  }
  return c.json(await verifyPublic(c.env.cafe_cabra_agenda_db, c.req.param('numero').slice(0, 40)), 200, headers);
});
