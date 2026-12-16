// Límite por ventana fija sobre la tabla rateLimit (la misma que usa Better Auth), con un único
// UPDATE atómico. Sirve para frenar abuso en endpoints públicos (inscripción, recuperación de
// clave) reutilizando la infraestructura que ya existe, sin agregar estado nuevo.
// Devuelve true si la petición entra dentro del límite y false si lo supera.
export async function dentroDeLimite(
  db: D1Database,
  key: string,
  max: number,
  ventanaMs: number,
  ahora = Date.now(),
): Promise<boolean> {
  const fila = await db.prepare(`INSERT INTO rateLimit (id, key, count, last_request) VALUES (?1, ?1, 1, ?2)
    ON CONFLICT(id) DO UPDATE SET count = CASE WHEN ?2 - last_request > ?3 THEN 1 ELSE count + 1 END,
      last_request = CASE WHEN ?2 - last_request > ?3 THEN ?2 ELSE last_request END
    RETURNING count`).bind(key, ahora, ventanaMs).first<{ count: number }>();
  return (fila?.count ?? 1) <= max;
}
