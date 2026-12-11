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
  referenciaId: number | null; // reserva relacionada, para abrir el detalle exacto desde la campanita
}

// Inserta una notificación persistente. Se llama junto al evento de tiempo real.
export async function crearNotificacion(db: DB, tipo: string, texto: string, referenciaId?: number | null): Promise<void> {
  await db.insert(notificacion).values({ tipo, texto, referenciaId: referenciaId ?? null });
}
// Variante para los puntos que trabajan con el binding D1 directo (fuera de Drizzle).
export async function crearNotificacionD1(d1: D1Database, tipo: string, texto: string, referenciaId?: number | null): Promise<void> {
  await d1.prepare('INSERT INTO notificacion (tipo, texto, referencia_id) VALUES (?, ?, ?)').bind(tipo, texto, referenciaId ?? null).run();
}

// Si tras una inscripción la edición quedó sin cupo, deja una notificación. Como una vez lleno
// ya no entran más inscripciones, el aviso se genera una sola vez (en la que ocupa el último cupo).
export async function avisarCupoCompleto(d1: D1Database, eventoId: number, edicionId: string, titulo: string): Promise<void> {
  const fila = await d1.prepare(`
    SELECT CASE WHEN e.controla_cupo=1 AND d.cupo_maximo IS NOT NULL
             AND (SELECT COUNT(*) FROM reservas r WHERE r.evento_id=d.evento_id AND (r.edicion_id=d.id OR r.edicion_id IS NULL)
                  AND (r.estado='CONFIRMADO' OR (r.estado='RESERVADO' AND (r.expira_en IS NULL OR r.expira_en>unixepoch())))) >= d.cupo_maximo
           THEN 1 ELSE 0 END AS lleno
    FROM ediciones d JOIN eventos e ON e.id=d.evento_id
    WHERE d.id=? AND d.evento_id=?`).bind(edicionId, eventoId).first<{ lleno: number }>();
  if (fila?.lleno) await crearNotificacionD1(d1, 'CUPO_COMPLETO', `El curso ${titulo} completó su cupo`);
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
    referenciaId: f.referenciaId ?? null,
  }));
  const conteo = await db.select({ total: sql<number>`count(*)` }).from(notificacion).where(isNull(notificacion.leidaEn));
  return { items, noLeidas: Number(conteo[0]?.total ?? 0) };
}

// Marca como leídas todas las notificaciones pendientes.
export async function marcarLeidas(db: DB): Promise<void> {
  await db.update(notificacion).set({ leidaEn: new Date() }).where(isNull(notificacion.leidaEn));
}