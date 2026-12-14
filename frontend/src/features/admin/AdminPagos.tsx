import { useEffect, useState } from 'react';
import { FaMagnifyingGlass } from 'react-icons/fa6';
import type { AdminPago, AdminPagoList } from '@cafecabra/shared';
import { formatMonto } from './useAdminPanel';
import { TableSkeleton } from '../../components/Skeleton';
import { Alert } from '../../components/Alert';

const CAMPO = 'w-full rounded-lg border border-[#d4d4d4] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none';
const dateTime = (value: number | null) => value ? new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santiago' }).format(new Date(value * 1000)) : 'Sin fecha';
const ult4 = (value: string | null) => value ? `---- ${value.slice(-4)}` : 'No detectada';

function badge(pago: AdminPago): { texto: string; clase: string } {
  if (pago.estado === 'CONCILIADO') return { texto: 'Conciliado', clase: 'bg-[#e7f4ea] text-[#1a7f37]' };
  if (pago.reservaId) return { texto: 'Pendiente', clase: 'bg-[#fdf3c9] text-[#7a6200]' };
  return { texto: 'Sin asociar', clase: 'bg-[#fde8e8] text-[#b3261e]' };
}

export function AdminPagos({ refreshKey }: { refreshKey: number }) {
  const [items, setItems] = useState<AdminPago[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [estado, setEstado] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const params = new URLSearchParams(estado ? { estado } : {});
    fetch(`/api/admin/pagos?${params}`, { credentials: 'include', signal: controller.signal })
      .then(async res => { const body = await res.json(); if (!res.ok) throw new Error(body.error ?? 'No pudimos cargar los pagos.'); return body as AdminPagoList; })
      .then(body => { if (!controller.signal.aborted) setItems(body.items); })
      .catch(err => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'No pudimos cargar los pagos.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [estado, refreshKey]);

  return <section aria-label="Pagos" className="space-y-6">
    <div className="flex flex-wrap items-end gap-3 rounded-lg border border-[#e5e5e5] bg-white p-4">
      <label className="flex min-w-0 max-w-full flex-col gap-1 text-sm">
        <span className="font-medium text-[#111111]">Estado</span>
        <select className={CAMPO} value={estado} onChange={event => setEstado(event.target.value)}>
          <option value="">Todos los comprobantes</option>
          <option value="PENDIENTE">Pendientes</option>
          <option value="CONCILIADO">Conciliados</option>
          <option value="HUERFANO">Sin asociar</option>
        </select>
      </label>
    </div>

    <p className="text-sm text-[#6b6b6b]">Comprobantes recibidos en pagos@cafecabra.cl. Los "sin asociar" son transferencias que llegaron pero no calzaron con ninguna inscripción; revísalos para no perder pagos.</p>

    {loading && <TableSkeleton rows={6} cols={5} />}
    {error && !loading && <Alert variant="error">{error}</Alert>}

    {items && !loading && !error && (items.length === 0
      ? <p className="rounded-lg border border-[#e5e5e5] bg-white p-6 text-center text-sm text-[#9a9a9a]">No hay comprobantes para este filtro.</p>
      : <ul className="space-y-3">
          {items.map(pago => {
            const marca = badge(pago);
            return <li key={pago.id} className="space-y-2 rounded-lg border border-[#e5e5e5] bg-white p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-[#111111]">{pago.monto != null ? formatMonto(Math.round(pago.monto)) : 'Monto no detectado'}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${marca.clase}`}>{marca.texto}</span>
              </div>
              <dl className="grid gap-x-4 gap-y-0.5 text-xs text-[#6b6b6b] sm:grid-cols-2">
                <div><span className="text-[#9a9a9a]">Banco: </span>{pago.bancoOrigen || 'No detectado'}</div>
                <div><span className="text-[#9a9a9a]">Cuenta origen: </span>{ult4(pago.cuentaOrigen)}</div>
                <div><span className="text-[#9a9a9a]">Cuenta destino: </span>{ult4(pago.cuentaDestino)}</div>
                <div><span className="text-[#9a9a9a]">Transacción: </span>{pago.transaccion || 'Sin dato'}</div>
                <div className="sm:col-span-2 [overflow-wrap:anywhere]"><span className="text-[#9a9a9a]">Remitente: </span>{pago.remitente || 'Desconocido'}</div>
                <div className="sm:col-span-2"><span className="text-[#9a9a9a]">Recibido: </span>{dateTime(pago.recibidoEn)}</div>
                {pago.reservaId && <div className="sm:col-span-2 [overflow-wrap:anywhere]"><span className="text-[#9a9a9a]">Inscripción: </span>{pago.reservaAttendee} - {pago.reservaEvento} ({pago.reservaCodigo})</div>}
              </dl>
              {pago.comprobanteUrl && <a href={pago.comprobanteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-[#111111] underline underline-offset-2 hover:text-black"><FaMagnifyingGlass aria-hidden="true" /> Ver comprobante</a>}
            </li>;
          })}
        </ul>)}
  </section>;
}