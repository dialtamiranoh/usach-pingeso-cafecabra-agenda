import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaCircleCheck, FaCircleXmark, FaTriangleExclamation } from 'react-icons/fa6';
import type { PublicCertificateVerification } from '@cafecabra/shared';

const MENSAJES: Record<PublicCertificateVerification['result'], { titulo: string; detalle: string; clase: string; Icon: typeof FaCircleCheck }> = {
  VALIDO: { titulo: 'Certificado válido', detalle: 'Este certificado fue emitido por Café Cabra y está vigente.', clase: 'border-[#b9dfc2] bg-[#e7f4ea] text-[#1a7f37]', Icon: FaCircleCheck },
  NO_ENCONTRADO: { titulo: 'Certificado no encontrado', detalle: 'No existe un certificado con ese número. Revisa que esté bien escrito.', clase: 'border-[#f0c4c1] bg-[#fbeae9] text-[#b3261e]', Icon: FaCircleXmark },
  FORMATO_INVALIDO: { titulo: 'Número con formato inválido', detalle: 'El número tiene letras y dígitos, por ejemplo CC20261207K7Q2M9.', clase: 'border-[#ecd98f] bg-[#fdf3c9] text-[#7a6200]', Icon: FaTriangleExclamation },
};

// Página pública (sin inicio de sesión): muestra solo curso, fecha y nombre abreviado.
export default function VerifyCertificatePage() {
  const { numero = '' } = useParams();
  const navigate = useNavigate();
  const [input, setInput] = useState(numero);
  const [result, setResult] = useState<PublicCertificateVerification | null>(null);
  const [loading, setLoading] = useState(!!numero);
  const [error, setError] = useState('');

  useEffect(() => {
    setInput(numero); setResult(null); setError('');
    if (!numero) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/certificados/verificar/${encodeURIComponent(numero)}`, { signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (response.status === 429) throw new Error('Demasiadas consultas. Intenta nuevamente en un minuto.');
        if (!response.ok) throw new Error(body.error ?? 'No pudimos comprobar el certificado.');
        if (!controller.signal.aborted) setResult(body);
      })
      .catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'No pudimos comprobar el certificado.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [numero]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const limpio = input.trim().replace(/\s+/g, '');
    if (limpio) navigate(`/verificar/${encodeURIComponent(limpio.toUpperCase())}`);
  }
  const info = result ? MENSAJES[result.result] : null;

  return <main id="contenido" className="container mx-auto max-w-xl space-y-6 px-4 py-10">
    <meta name="robots" content="noindex" />
    <h1 className="text-2xl font-semibold text-[#111111]">Verificar certificado</h1>
    <form className="flex flex-wrap items-end gap-3" onSubmit={submit}>
      <label className="flex min-w-0 flex-1 basis-full flex-col gap-1 text-sm sm:basis-auto"><span className="font-medium text-[#111111]">Número de certificado</span>
        <input className="w-full rounded-lg border border-[#d4d4d4] px-3 py-2 font-mono text-sm uppercase" value={input} maxLength={40} onChange={event => setInput(event.target.value)} placeholder="CC20261207K7Q2M9" autoComplete="off" spellCheck={false} /></label>
      <button type="submit" className="rounded-md bg-[#111111] px-4 py-2 text-sm font-medium text-white hover:bg-black disabled:opacity-50" disabled={!input.trim() || loading}>Comprobar</button>
    </form>
    {loading && <p role="status" className="text-sm text-[#6b6b6b]">Comprobando...</p>}
    {error && <p role="alert" className="text-sm text-[#b3261e]">{error}</p>}
    {result && info && <div role="status" className={`space-y-2 rounded-lg border p-4 text-sm ${info.clase}`}>
      <p className="flex items-center gap-2 text-base font-semibold"><info.Icon aria-hidden="true" /> {info.titulo}</p>
      <p>{info.detalle}</p>
      {result.course && <dl className="space-y-1 text-[#111111]">
        <div><dt className="inline text-[#6b6b6b]">Participante: </dt><dd className="inline">{result.attendee}</dd></div>
        <div><dt className="inline text-[#6b6b6b]">Curso: </dt><dd className="inline">{result.course}</dd></div>
        <div><dt className="inline text-[#6b6b6b]">Fecha: </dt><dd className="inline">{result.dateText}</dd></div>
        <div><dt className="inline text-[#6b6b6b]">Número: </dt><dd className="inline font-mono">{result.numero}</dd></div>
      </dl>}
    </div>}
    <p className="text-xs text-[#6b6b6b]">Por privacidad solo se muestra el nombre abreviado del participante.</p>
  </main>;
}
