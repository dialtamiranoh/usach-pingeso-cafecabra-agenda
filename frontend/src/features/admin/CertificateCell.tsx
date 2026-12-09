import { useState } from 'react';
import type { AdminEnrollment } from '@cafecabra/shared';

const BTN = 'inline-flex items-center justify-center rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';

async function post<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'No pudimos completar la operación.');
  return data;
}

const SEG = 'px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const NEUTRO = 'text-[#111111] hover:bg-[#f5f5f4]';

// Control de dos opciones juntas (Sí | No) para marcar asistencia o aprobación.
function Interruptor({ valor, si, no, etiqueta, disabled, onChange }: { valor: boolean | null; si: string; no: string; etiqueta: string; disabled: boolean; onChange: (value: boolean) => void }) {
  return <div className="inline-flex overflow-hidden rounded-md border border-[#d4d4d4]" role="group" aria-label={etiqueta}>
    <button type="button" aria-pressed={valor === true} disabled={disabled} onClick={() => onChange(true)}
      className={`${SEG} ${valor === true ? 'bg-[#e7f4ea] text-[#1a7f37]' : NEUTRO}`}>{si}</button>
    <button type="button" aria-pressed={valor === false} disabled={disabled} onClick={() => onChange(false)}
      className={`${SEG} border-l border-[#d4d4d4] ${valor === false ? 'bg-[#fbeae9] text-[#b3261e]' : NEUTRO}`}>{no}</button>
  </div>;
}

// Tres celdas de la tabla de inscritos (Asistencia, Prueba y Certificado) que comparten estado.
export function CertificateCells({ item, onChanged }: { item: AdminEnrollment; onChanged: () => void }) {
  const cell = item.certificateCell;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const vacio = <span className="text-xs text-[#9a9a9a]">—</span>;
  if (!cell || !cell.eligible) return <><td>{vacio}</td><td>{vacio}</td><td>{vacio}</td></>;

  async function run(action: () => Promise<unknown>) {
    if (pending) return;
    setPending(true); setError('');
    try { await action(); onChanged(); }
    catch (error) { setError(error instanceof Error ? error.message : 'No pudimos completar la operación.'); }
    finally { setPending(false); }
  }
  const mark = (attended: boolean) => run(() => post(`/api/admin/asistencia/reservas/${item.id}`, { asistio: attended }));
  const grade = (approved: boolean) => run(() => post(`/api/admin/aprobacion/reservas/${item.id}`, { aprobo: approved }));
  const issue = () => run(() => post(`/api/admin/certificados/reserva/${item.id}/emitir`, {}));
  const bloqueado = Boolean(cell.certificate) || pending; // con certificado ya no se cambia nada
  const aprobado = !cell.hasTest || cell.approved === true;

  return <>
    <td>{cell.started
      ? <Interruptor valor={cell.attended} si="Asistió" no="No" etiqueta={`Asistencia de ${item.attendee}`} disabled={bloqueado} onChange={mark} />
      : <span className="text-xs text-[#6b6b6b]">Aún no comienza</span>}</td>
    <td>{!cell.hasTest ? vacio : cell.started
      ? <Interruptor valor={cell.approved} si="Aprobó" no="No" etiqueta={`Prueba de ${item.attendee}`} disabled={Boolean(cell.certificate) || pending} onChange={grade} />
      : vacio}</td>
    <td>
      {cell.certificate
        ? <span className="font-mono text-xs text-[#111111]">{cell.certificate.numero}</span>
        : !cell.started ? vacio
        : cell.attended !== true ? <span className="text-xs text-[#6b6b6b]">Falta asistencia</span>
        : !aprobado ? <span className="text-xs text-[#6b6b6b]">Falta aprobación</span>
        : cell.finished
          ? <button type="button" disabled={pending} onClick={issue} className={`${BTN} border-[#111111] bg-[#111111] !text-white hover:bg-black`}>{pending ? 'Generando...' : 'Generar'}</button>
          : <span className="text-xs text-[#6b6b6b]">Al terminar el curso</span>}
      {error && <p role="alert" className="mt-1 max-w-[200px] text-xs text-[#b3261e]">{error}</p>}
    </td>
  </>;
}
