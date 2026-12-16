import type { CatalogEvent } from '@cafecabra/shared';
import type { BookingSession } from '../booking/booking-data';
import { faseTemporal, type FaseTemporal } from '../admin/eventos';

// Fase temporal para el catálogo público, reutilizando la misma lógica del panel. Deriva las
// fechas de las ediciones del evento (no se guarda en base).
export function faseTemporalCatalogo(event: Pick<CatalogEvent, 'status' | 'editions'>): FaseTemporal | null {
  const dates = (event.editions ?? []).flatMap(ed => ed.dates).filter(d => d.date);
  if (!dates.length) return null;
  // schedule es 'HH:MM-HH:MM'; se arma inicio/fin con hora (AAAA-MM-DDTHH:MM) para comparar con la hora actual.
  const inicios = dates.map(d => `${d.date}T${(d.schedule?.split('-')[0] ?? '00:00').trim()}`).sort();
  const fines = dates.map(d => `${d.date}T${(d.schedule?.split('-')[1] ?? '23:59').trim()}`).sort();
  return faseTemporal({ estado: event.status, inicioEn: inicios[0], finEn: fines[fines.length - 1] });
}

export interface CatalogItem extends Omit<CatalogEvent, 'image'> {
  image: string;
  imageAlt: string;
  action: string;
  topics: string[];
  sessions: BookingSession[];
}

const chileClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

// Solo para el listado del inicio. Conserva los datos de otras ediciones para
// no interrumpir el detalle ni una inscripción que ya se esté revisando.
export function availableCatalogSessions(item: CatalogItem, now = new Date()): BookingSession[] {
  if (item.status !== 'ABIERTO') return [];
  const parts = Object.fromEntries(chileClock.formatToParts(now).map(part => [part.type, part.value]));
  const localNow = `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
  return item.sessions.filter(session => {
    if (session.remainingSeats <= 0 || !session.days.length) return false;
    // Una edición de varias jornadas se toma completa: no se ofrece si ya comenzó.
    const first = session.days.map(day => `${day.date}T${day.startTime}`).sort()[0];
    return first > localNow;
  });
}

export function isCatalogItemAvailable(item: CatalogItem, now = new Date()): boolean {
  return availableCatalogSessions(item, now).length > 0;
}

export function firstAvailableCatalogDate(item: CatalogItem, now = new Date()): string {
  return availableCatalogSessions(item, now).map(session => session.date).sort()[0] ?? '9999-12-31';
}

// Primera fecha del evento (AAAA-MM-DD) para ordenar el catálogo; sin fechas, va al final.
export function primeraFechaCatalogo(event: Pick<CatalogEvent, 'editions'>): string {
  const fechas = (event.editions ?? []).flatMap(ed => ed.dates.map(d => d.date)).filter(Boolean).sort();
  return fechas[0] ?? '9999-12-31';
}

// Fotografía decorativa provisional, no es una foto oficial del curso.
export const heroImage = 'https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=900&q=85';
export const formatPrice = (price: number) => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(price);

export function toCatalogItem(event: CatalogEvent): CatalogItem {
  const sessions: BookingSession[] = event.status !== 'ABIERTO' ? [] : (event.editions ?? []).flatMap(edition => {
    if (edition.status !== 'ABIERTO') return [];
    const days = edition.dates.flatMap(day => {
      const times = day.schedule?.match(/^([01]\d|2[0-3]):[0-5]\d\s*[-–]\s*([01]\d|2[0-3]):[0-5]\d$/);
      if (!times) return [];
      const [startTime, endTime] = day.schedule!.split(/\s*[-–]\s*/);
      return startTime < endTime ? [{ date: day.date, startTime, endTime }] : [];
    });
    if (!days.length || days.length !== edition.dates.length) return [];
    return [{ ...days[0], id: edition.id, courseId: event.id, days, remainingSeats: edition.remainingSeats ?? Infinity }];
  });
  return {
    ...event, image: event.image ?? '', images: event.images?.length ? event.images : event.image ? [event.image] : [], imageAlt: event.title, action: event.type === 'Curso' ? 'Ver curso' : 'Ver evento',
    topics: event.description.split('\n').filter(line => line.startsWith('• ')).map(line => line.slice(2)),
    sessions,
  };
}
