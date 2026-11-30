import { desc, isNull, sql } from 'drizzle-orm';
import type { createDb } from '../db';
import { notificacion } from '../db/schema';

type DB = ReturnType<typeof createDb>;

export interface NotificacionItem {
  id: number;
  tipo: string;
  texto: string;
  creadaEn: number; // epoch en milisegundos
  leida: boolean;
}

// Inserta una notificación persistente. Se llama junto al evento de tiempo real.
export async function crearNotificacion(db: DB, tipo: string, texto: string): Promise<void> {
  await db.insert(notificacion).values({ tipo, texto });
}

// Lista las notificaciones más recientes y el total sin leer (contado sobre toda la tabla,
// no solo sobre las que se devuelven).
export async function listarNotificaciones(db: DB, limite = 30): Promise<{ items: NotificacionItem[]; noLeidas: number }> {
  const filas = await db.select().from(notificacion).orderBy(desc(notificacion.creadaEn)).limit(limite);
  const items: NotificacionItem[] = filas.map(f => ({
    id: f.id,
    tipo: f.tipo,
    texto: f.texto,
    creadaEn: f.creadaEn ? f.creadaEn.getTime() : 0,
    leida: f.leidaEn != null,
  }));
  const conteo = await db.select({ total: sql<number>`count(*)` }).from(notificacion).where(isNull(notificacion.leidaEn));
  return { items, noLeidas: Number(conteo[0]?.total ?? 0) };
}

// Marca como leídas todas las notificaciones pendientes.
export async function marcarLeidas(db: DB): Promise<void> {
  await db.update(notificacion).set({ leidaEn: new Date() }).where(isNull(notificacion.leidaEn));
}