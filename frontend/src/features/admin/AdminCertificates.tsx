import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FaXmark, FaChevronLeft, FaChevronRight, FaMagnifyingGlass, FaArrowsRotate, FaCertificate, FaDownload, FaArrowUpRightFromSquare, FaCircleCheck, FaCircleXmark, FaTriangleExclamation, FaPaperPlane } from 'react-icons/fa6';
import type { AdminCertificate, AdminCertificateList, CertificateVerification } from '@cafecabra/shared';
import { TableSkeleton } from '../../components/Skeleton';

const dateTime = (value: number) => new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Santiago' }).format(new Date(value * 1000));

const CAMPO = 'w-full rounded-lg border border-[#d4d4d4] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none';
const BTN_UTIL = 'inline-flex items-center justify-center gap-2 rounded-md border border-[#d4d4d4] px-3 py-1.5 text-sm font-medium text-[#111111] transition-colors hover:bg-[#f5f5f4] disabled:cursor-not-allowed disabled:opacity-50';
const BTN_PRIMARIO = 'inline-flex items-center justify-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-sm font-medium !text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-50';

async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { credentials: 'include', ...options });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? 'No pudimos completar la operación.');
  return body;
}

const pdfUrl = (id: number, descargar = false) => `/api/admin/certificados/${id}/pdf${descargar ? '?descargar=1' : ''}`;
const RESULTADOS: Record<CertificateVerification['result'], { titulo: string; detalle: string; clase: string; Icon: typeof FaCircleCheck }> = {
  VALIDO: { titulo: 'Certificado válido', detalle: 'El número existe y el certificado es auténtico.', clase: 'border-[#b9dfc2] bg-[#e7f4ea] text-[#1a7f37]', Icon: FaCircleCheck },
  NO_ENCONTRADO: { titulo: 'Certificado no encontrado', detalle: 'No existe un certificado con ese número. Revisa que esté bien escrito.', clase: 'border-[#f0c4c1] bg-[#fbeae9] text-[#b3261e]', Icon: FaCircleXmark },
  FORMATO_INVALIDO: { titulo: 'Número con formato inválido', detalle: 'Debe verse así: CC20261207K7Q2M9.', clase: 'border-[#ecd98f] bg-[#fdf3c9] text-[#7a6200]', Icon: FaTriangleExclamation },
};

export function AdminCertificates() {
  return <CertificatesTab />;
}

const EMAIL_LABEL = { PENDIENTE: 'Sin enviar', ENVIANDO: 'Enviando', ENVIADO: 'Enviado', ERROR: 'Error' } as const;

function CertificatesTab() {
  const [data, setData] = useState<AdminCertificateList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<AdminCertificate | null>(null);

  const [numero, setNumero] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<CertificateVerification | null>(null);
  const [verifyError, setVerifyError] = useState('');

  const [emitting, setEmitting] = useState(false);
  const [sendingId, setSendingId] = useState<number | null>(null);
  const [rowError, setRowError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    const params = new URLSearchParams({ q: query, page: String(page) });
    api<AdminCertificateList>(`/api/admin/certificados?${params}`, { signal: controller.signal })
      .then(body => { if (!controller.signal.aborted) setData(body); })
      .catch(error => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, page, revision]);

  // Busca mientras se escribe (con una pequeña espera para no consultar en cada tecla).
  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setQuery(search.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!numero.trim() || verifying) return;
    setVerifying(true); setVerifyError(''); setVerification(null);
    try { setVerification(await api<CertificateVerification>(`/api/admin/certificados/verificar?${new URLSearchParams({ numero })}`)); }
    catch (error) { setVerifyError(error instanceof Error ? error.message : 'No pudimos comprobar el certificado.'); }
    finally { setVerifying(false); }
  }

  async function emitPending() {
    if (emitting) return;
    setEmitting(true); setNotice(''); setError('');
    try {
      const result = await api<{ emitidos: number; pendientes: number }>('/api/admin/certificados/emitir-pendientes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(30000) });
      setNotice(result.emitidos === 0 ? 'No había certificados por emitir.' : `${result.emitidos} ${result.emitidos === 1 ? 'certificado emitido' : 'certificados emitidos'}.${result.pendientes ? ` Quedan ${result.pendientes} por emitir: vuelve a presionar el botón.` : ''}`);
      setRevision(value => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : 'No pudimos emitir los certificados.'); }
    finally { setEmitting(false); }
  }

  async function sendPending() {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const r = await api<{ enviados: number; errores: number; pendientes: number }>('/api/admin/certificados/enviar-pendientes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(60000) });
      setNotice(`Correos enviados: ${r.enviados}.${r.errores ? ` Con error: ${r.errores}.` : ''}${r.pendientes ? ` Faltan ${r.pendientes}: vuelve a presionar.` : ''}`); setRevision(v => v + 1);
    } catch (error) { setError(error instanceof Error ? error.message : 'No pudimos enviar los correos.'); }
    finally { setBusy(false); }
  }
  const filtros = new URLSearchParams({ q: query });

  async function sendRow(item: AdminCertificate) {
    if (sendingId !== null) return;
    setSendingId(item.id); setRowError(''); setNotice('');
    try {
      await api<AdminCertificate>(`/api/admin/certificados/${item.id}/enviar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(30000) });
      setNotice(`Certificado enviado a ${item.email}.`); setRevision(value => value + 1);
    } catch (error) { setRowError(error instanceof Error ? error.message : 'No pudimos enviar el correo.'); }
    finally { setSendingId(null); }
  }

  const result = verification ? RESULTADOS[verification.result] : null;

  return <section aria-labelledby="certificados-title" className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 id="certificados-title" className="text-lg font-semibold text-[#111111]">Certificados</h2>
        <p className="text-sm text-[#6b6b6b]">Se emiten al terminar el curso, solo a quienes asistieron (la asistencia se marca en Inscritos). Aquí puedes verlos, descargarlos y comprobar su validez.</p>
      </div>
      <button type="button" className={BTN_UTIL} onClick={() => setRevision(value => value + 1)}><FaArrowsRotate aria-hidden="true" /> Actualizar</button>
    </div>

    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#e5e5e5] bg-white p-4 text-sm">
      {/* El envío automático por correo existe en el servidor pero está apagado: solo el administrador envía, con los botones. */}
      <p className="text-[#111111]">Correos enviados: <strong>{data ? `${data.emailsSent} de ${data.emailsTotal}` : '—'}</strong></p>
      <button type="button" className={BTN_UTIL} disabled={busy} onClick={sendPending}>Enviar correos pendientes</button>
      <a className={BTN_UTIL} href={`/api/admin/certificados/exportar.csv?${filtros}`}>Exportar CSV</a>
      <a className={BTN_UTIL} href={`/api/admin/certificados/descargar.zip?${filtros}`} title="Hasta 100 certificados por descarga">Descargar ZIP</a>
    </div>

    {/* Comprobación de validez */}
    <form className="space-y-3 rounded-lg border border-[#e5e5e5] bg-white p-4" onSubmit={verify}>
      <h3 className="text-sm font-semibold text-[#111111]">Comprobar un certificado</h3>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 basis-full flex-1 flex-col gap-1 text-sm sm:min-w-[260px] sm:basis-auto">
          <span className="font-medium text-[#111111]">Número de certificado</span>
          <input className={`${CAMPO} font-mono uppercase`} value={numero} maxLength={40} onChange={event => { setNumero(event.target.value); setVerification(null); setVerifyError(''); }} placeholder="CC20261207K7Q2M9" autoComplete="off" spellCheck={false} />
        </label>
        <button type="submit" className={BTN_PRIMARIO} disabled={verifying || !numero.trim()}><FaCertificate aria-hidden="true" /> {verifying ? 'Comprobando...' : 'Comprobar'}</button>
      </div>
      {verifyError && <p role="alert" className="text-sm text-[#b3261e]">{verifyError}</p>}
      {verification && result && <div role="status" className={`space-y-2 rounded-lg border p-3 text-sm ${result.clase}`}>
        <p className="flex items-center gap-2 font-semibold"><result.Icon aria-hidden="true" /> {result.titulo}</p>
        <p>{result.detalle}</p>
        {verification.certificate && <div className="space-y-1 text-[#111111]">
          <p><span className="text-[#6b6b6b]">Participante: </span>{verification.certificate.attendee}</p>
          <p><span className="text-[#6b6b6b]">Curso: </span>{verification.certificate.course}</p>
          <p><span className="text-[#6b6b6b]">Fecha: </span>{verification.certificate.dateText}</p>
          <button type="button" className={`${BTN_UTIL} mt-1 bg-white`} onClick={() => setSelected(verification.certificate)}><FaMagnifyingGlass aria-hidden="true" /> Ver certificado</button>
        </div>}
      </div>}
    </form>

    {/* Pendientes de emisión */}
    {data && data.pending > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#fdf3c9] px-4 py-3 text-sm text-[#7a6200]">
      <p>{data.pending === 1 ? 'Hay 1 certificado por emitir.' : `Hay ${data.pending} certificados por emitir.`} Se emiten automáticamente cada 15 minutos (solo a quienes tienen asistencia marcada).</p>
      <button type="button" className={BTN_PRIMARIO} onClick={emitPending} disabled={emitting}><FaCertificate aria-hidden="true" /> {emitting ? 'Emitiendo...' : 'Emitir ahora'}</button>
    </div>}
    {notice && <p role="status" className="rounded-md bg-[#e7f4ea] px-3 py-2 text-sm text-[#1a7f37]">{notice}</p>}

    <div className="rounded-lg border border-[#e5e5e5] bg-white p-4">
      <label className="flex min-w-0 max-w-full flex-col gap-1 text-sm">
        <span className="font-medium text-[#111111]">Buscar</span>
        <input type="search" className={CAMPO} value={search} maxLength={120} onChange={event => setSearch(event.target.value)} placeholder="Número, participante, curso, correo o fecha (08/12/2026)" />
      </label>
    </div>

    {loading && !data && <TableSkeleton rows={6} cols={6} />}
    {rowError && <p role="alert" className="text-sm text-[#b3261e]">{rowError}</p>}
    {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}

    {data && !error && <div className="space-y-4">
      <p className="text-sm text-[#6b6b6b]">{data.total} {data.total === 1 ? 'certificado' : 'certificados'}</p>
      <div className="overflow-x-auto rounded-lg border border-[#e5e5e5] bg-white">
        <table className="min-w-full divide-y divide-[#e5e5e5] text-sm">
          <thead className="text-left">
            <tr className="*:whitespace-nowrap *:px-3 *:py-2 *:font-medium *:text-[#111111]">
              <th scope="col">Número</th><th scope="col">Participante</th><th scope="col">Curso</th><th scope="col">Emitido</th><th scope="col">Correo</th><th scope="col">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e5e5e5]">
            {data.items.map(item => <tr key={item.id} className="*:px-3 *:py-2 *:align-top">
              <td className="whitespace-nowrap font-mono text-xs text-[#111111]">{item.numero}</td>
              <th scope="row" className="text-left font-medium text-[#111111]">{item.attendee}</th>
              <td className="text-[#111111]">{item.course}<p className="text-xs text-[#6b6b6b]">{item.dateText}</p></td>
              <td className="whitespace-nowrap text-[#6b6b6b]">{dateTime(item.issuedAt)}</td>
              <td className="whitespace-nowrap text-[#6b6b6b]">{EMAIL_LABEL[item.emailStatus]}</td>
              <td><div className="flex flex-wrap gap-2">
                <button type="button" className={BTN_UTIL} onClick={() => setSelected(item)} aria-label={`Ver certificado de ${item.attendee}`}><FaMagnifyingGlass aria-hidden="true" /> Ver certificado</button>
                <button type="button" className={BTN_UTIL} disabled={!item.email || sendingId !== null} onClick={() => sendRow(item)} aria-label={`${item.emailStatus === 'ENVIADO' ? 'Reenviar' : 'Enviar'} certificado de ${item.attendee} por correo`}>
                  <FaPaperPlane aria-hidden="true" /> {sendingId === item.id ? 'Enviando...' : item.emailStatus === 'ENVIADO' ? 'Reenviar correo' : 'Enviar correo'}</button>
              </div></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {!data.items.length && !loading && <p className="text-sm text-[#9a9a9a]">{query ? 'No hay certificados para esta búsqueda.' : 'Aún no se han emitido certificados.'}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={BTN_UTIL} disabled={page === 1 || loading} onClick={() => setPage(value => value - 1)}><FaChevronLeft aria-hidden="true" /> Anterior</button>
        <span className="order-first w-full text-center text-sm text-[#6b6b6b] sm:order-none sm:w-auto">Página {page} de {Math.max(1, Math.ceil(data.total / data.pageSize))}</span>
        <button type="button" className={BTN_UTIL} disabled={page * data.pageSize >= data.total || loading} onClick={() => setPage(value => value + 1)}>Siguiente <FaChevronRight aria-hidden="true" /></button>
      </div>
    </div>}

    {selected && <CertificateDialog key={selected.id} initial={selected} onClose={() => setSelected(null)} onChanged={() => { setRevision(value => value + 1); setVerification(null); }} />}
  </section>;
}

function CertificateDialog({ initial, onClose, onChanged }: { initial: AdminCertificate; onClose: () => void; onChanged: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [cert, setCert] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [sentNote, setSentNote] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function sendEmail() {
    if (pending) return;
    setPending(true); setError(''); setSentNote('');
    try {
      setCert(await api<AdminCertificate>(`/api/admin/certificados/${cert.id}/enviar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(30000) }));
      setSentNote('Correo enviado.'); onChanged();
    } catch (error) { setError(error instanceof Error ? error.message : 'No pudimos enviar el correo.'); }
    finally { setPending(false); }
  }

  return <dialog ref={dialog} aria-labelledby="certificado-detail-title" onClose={onClose} onCancel={event => { if (pending) event.preventDefault(); }}
    className="m-auto w-[calc(100%-2rem)] max-w-3xl rounded-lg bg-white p-0 backdrop:bg-black/50">
    <div className="max-h-[90dvh] space-y-5 overflow-y-auto p-4 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="certificado-detail-title" className="text-lg font-semibold text-[#111111]">Certificado</h2>
          <p className="font-mono text-sm text-[#6b6b6b] [overflow-wrap:anywhere]">{cert.numero}</p>
        </div>
        <button type="button" aria-label="Cerrar certificado" disabled={pending} onClick={() => dialog.current?.close()}
          className="flex size-11 shrink-0 items-center justify-center rounded-md p-1 text-[#6b6b6b] transition-colors hover:bg-[#f5f5f4] disabled:opacity-50"><FaXmark aria-hidden="true" className="size-5" /></button>
      </div>

      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <div><dt className="text-[#6b6b6b]">Participante</dt><dd className="text-[#111111]">{cert.attendee}</dd></div>
        <div><dt className="text-[#6b6b6b]">Curso</dt><dd className="text-[#111111]">{cert.course}</dd></div>
        <div><dt className="text-[#6b6b6b]">Fecha del curso</dt><dd className="text-[#111111]">{cert.dateText}</dd></div>
        <div><dt className="text-[#6b6b6b]">Emitido</dt><dd className="text-[#111111]">{dateTime(cert.issuedAt)}</dd></div>
        <div><dt className="text-[#6b6b6b]">Correo</dt><dd className="text-[#111111]">{EMAIL_LABEL[cert.emailStatus]}{cert.emailSentAt ? ` • ${dateTime(cert.emailSentAt)}` : ''}{cert.email ? ` • ${cert.email}` : ''}</dd></div>
      </dl>

      <div className="space-y-2">
        <iframe title={`Vista previa del certificado ${cert.numero}`} src={pdfUrl(cert.id)} className="h-[50dvh] min-h-72 w-full rounded-lg border border-[#e5e5e5] bg-[#f5f5f4]" />
        <p className="text-xs text-[#6b6b6b]">Si tu navegador no muestra la vista previa (ocurre en algunos celulares), usa «Abrir en otra pestaña» o «Descargar PDF».</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <a href={pdfUrl(cert.id, true)} download={`certificado-${cert.numero}.pdf`} className={BTN_PRIMARIO}><FaDownload aria-hidden="true" /> Descargar PDF</a>
        <a href={pdfUrl(cert.id)} target="_blank" rel="noopener noreferrer" className={BTN_UTIL}><FaArrowUpRightFromSquare aria-hidden="true" /> Abrir en otra pestaña</a>
        {cert.email && <button type="button" className={BTN_UTIL} disabled={pending} onClick={sendEmail}>{cert.emailStatus === 'ENVIADO' ? 'Reenviar por correo' : 'Enviar por correo'}</button>}
      </div>

      {sentNote && <p role="status" className="text-sm text-[#1a7f37]">{sentNote}</p>}
      {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
    </div>
  </dialog>;
}
