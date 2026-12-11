// Centro de notificaciones del panel (campanita). El backend persiste las notificaciones,
// así que al entrar se recupera lo ocurrido mientras la sesión estuvo cerrada.
export interface NotificacionItem {
  id: number;
  tipo: string;
  texto: string;
  creadaEn: number; // epoch en milisegundos
  leida: boolean;
  referenciaId: number | null; // reserva relacionada, para abrir el detalle exacto
}

export async function obtenerNotificaciones(): Promise<{ items: NotificacionItem[]; noLeidas: number }> {
  try {
    const res = await fetch('/api/admin/notificaciones', { credentials: 'include' });
    if (!res.ok) return { items: [], noLeidas: 0 };
    return await res.json();
  } catch {
    return { items: [], noLeidas: 0 };
  }
}

export async function marcarNotificacionesLeidas(): Promise<void> {
  try {
    await fetch('/api/admin/notificaciones/marcar-leidas', { method: 'POST', credentials: 'include' });
  } catch {
    /* si falla, el contador vuelve a su estado real en la próxima carga */
  }
}