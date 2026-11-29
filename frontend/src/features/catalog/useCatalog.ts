import { useCallback, useEffect, useRef, useState } from 'react';
import type { CatalogResponse } from '@cafecabra/shared';
import { toCatalogItem, type CatalogItem } from './catalog-data';
import { useRealtime } from '../admin/useRealtime';

export function useCatalog() {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  // silencioso = true: refresco en segundo plano (tiempo real), sin spinner ni borrar lo mostrado.
  const cargar = useCallback(async (silencioso = false) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    if (!silencioso) { setLoading(true); setError(''); }
    try {
      const response = await fetch('/api/catalogo', { signal: controller.signal });
      if (!response.ok) throw new Error('No pudimos cargar los cursos. Intenta nuevamente.');
      const body: CatalogResponse = await response.json();
      if (!Array.isArray(body.events)) throw new Error('La respuesta del catálogo no es válida.');
      if (!controller.signal.aborted) { setItems(body.events.map(toCatalogItem)); setError(''); }
    } catch (e) {
      if (!controller.signal.aborted && !silencioso) setError(e instanceof Error ? e.message : 'No pudimos cargar los cursos.');
    } finally {
      if (!controller.signal.aborted && !silencioso) setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargar();
    return () => abortRef.current?.abort();
  }, [cargar]);

  // Actualización en vivo: cualquier evento del sistema (nueva reserva, cambio de cupo,
  // expiración, o creación/edición/cierre de eventos) refresca el catálogo en segundo plano.
  useRealtime(useCallback(() => { cargar(true); }, [cargar]));

  return { items, loading, error, retry: () => cargar() };
}