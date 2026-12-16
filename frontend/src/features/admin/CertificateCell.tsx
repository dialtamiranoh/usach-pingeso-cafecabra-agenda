import { useState } from 'react';
import { FaCheck, FaXmark, FaMagnifyingGlass, FaDownload, FaArrowUpRightFromSquare } from 'react-icons/fa6';
import type { AdminEnrollment } from '@cafecabra/shared';
import { Modal } from '../../components/Modal';
import { btnUtil, btnPrimario } from '../../components/buttonStyles';

const BTN = 'inline-flex items-center justify-center rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const pdfUrl = (id: number, descargar = false) => `/api/admin/certificados/${id}/pdf${descargar ? '?descargar=1' : ''}`;

async function post<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'No pudimos completar la operación.');
  return data;
}

// Toggle de HyperUI (hyperui.dev/components/application/toggles): un interruptor on/off.
// Encendido (verde, check) = sí (asistió/aprobó); apagado (gris, cruz) = no. Un valor sin marcar
// se muestra apagado; la distinción "sin marcar" se mantiene en el detalle de la inscripción.
function Toggle({ checked, etiqueta, disabled, onChange }: { checked: boolean; etiqueta: string; disabled: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className={`group relative inline-block h-7 w-12 rounded-full bg-[#d4d4d4] transition-colors has-checked:bg-[oklch(72.3%_.219_149.579)] [-webkit-tap-highlight-color:transparent] ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} aria-label={etiqueta} onChange={e => onChange(e.target.checked)} />
      <span className="absolute inset-y-0 start-0 m-1 grid size-5 place-content-center rounded-full bg-white text-[0.7rem] text-[#9a9a9a] transition-[inset-inline-start] peer-checked:start-5 peer-checked:text-[oklch(72.3%_.219_149.579)] peer-checked:*:first:hidden *:last:hidden peer-checked:*:last:block">
        <FaXmark aria-hidden="true" />
        <FaCheck aria-hidden="true" />
      </span>
    </label>
  );
}

// Tres celdas de la tabla de inscritos (Asistencia, Prueba y Certificado) que comparten estado.
export function CertificateCells({ item, onChanged }: { item: AdminEnrollment; onChanged: () => void }) {
  const cell = item.certificateCell;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [verCert, setVerCert] = useState<{ id: number; numero: string } | null>(null);
  const vacio = <span className="text-xs text-[#9a9a9a]">—</span>;
  if (!cell || !cell.eligible) return <><td>{vacio}</td><td>{vacio}</td><td>{vacio}</td></>;
  const cert = cell.certificate;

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
      ? <Toggle checked={cell.attended === true} etiqueta={`Asistencia de ${item.attendee}`} disabled={bloqueado} onChange={mark} />
      : <span className="text-xs text-[#6b6b6b]">Aún no comienza</span>}</td>
    <td>{!cell.hasTest ? vacio : cell.started
      ? <Toggle checked={cell.approved === true} etiqueta={`Prueba de ${item.attendee}`} disabled={Boolean(cell.certificate) || pending} onChange={grade} />
      : vacio}</td>
    <td>
      {cert
        ? <button type="button" className={`${btnUtil} text-xs`} onClick={() => setVerCert(cert)} aria-label={`Ver certificado de ${item.attendee}`}><FaMagnifyingGlass aria-hidden="true" /> Ver certificado</button>
        : !cell.started ? vacio
        : cell.attended !== true ? <span className="text-xs text-[#6b6b6b]">Falta asistencia</span>
        : !aprobado ? <span className="text-xs text-[#6b6b6b]">Falta aprobación</span>
        : cell.finished
          ? <button type="button" disabled={pending} onClick={issue} className={`${BTN} border-[#111111] bg-[#111111] !text-white hover:bg-black`}>{pending ? 'Generando...' : 'Generar'}</button>
          : <span className="text-xs text-[#6b6b6b]">Al terminar el curso</span>}
      {error && <p role="alert" className="mt-1 max-w-[200px] text-xs text-[#b3261e]">{error}</p>}
      {verCert && (
        <Modal titleId="ver-certificado-title" title="Certificado" subtitle={<span className="font-mono">{verCert.numero}</span>} onClose={() => setVerCert(null)} closeLabel="Cerrar certificado" maxWidth="max-w-3xl"
          footer={<>
            <a href={pdfUrl(verCert.id, true)} download={`certificado-${verCert.numero}.pdf`} className={btnPrimario}><FaDownload aria-hidden="true" /> Descargar PDF</a>
            <a href={pdfUrl(verCert.id)} target="_blank" rel="noopener noreferrer" className={btnUtil}><FaArrowUpRightFromSquare aria-hidden="true" /> Abrir en otra pestaña</a>
          </>}>
          <iframe title={`Vista previa del certificado ${verCert.numero}`} src={pdfUrl(verCert.id)} className="h-[50dvh] min-h-72 w-full rounded-lg border border-[#e5e5e5] bg-[#f5f5f4]" />
        </Modal>
      )}
    </td>
  </>;
}
