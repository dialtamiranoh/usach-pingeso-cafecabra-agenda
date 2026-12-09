import { useEffect, useState } from 'react';
import type { EnrollmentCertificateInfo } from '@cafecabra/shared';

// Datos de asistencia y certificado de una inscripción confirmada. Solo lectura: las acciones están en la tabla.
export function EnrollmentCertificate({ reservaId }: { reservaId: number }) {
  const [info, setInfo] = useState<EnrollmentCertificateInfo | null>(null);
  useEffect(() => {
    fetch(`/api/admin/certificados/reserva/${reservaId}`, { credentials: 'include' })
      .then(response => response.ok ? response.json() : null).then(setInfo).catch(() => setInfo(null));
  }, [reservaId]);
  if (!info) return null;
  const fila = (termino: string, valor: string) => <div className="grid min-w-0 gap-1 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-2">
    <dt className="text-[#6b6b6b]">{termino}</dt><dd className="min-w-0 [overflow-wrap:anywhere] text-[#111111]">{valor}</dd></div>;
  return <section className="space-y-2">
    <h3 className="text-sm font-semibold text-[#111111]">Asistencia y certificado</h3>
    <dl className="divide-y divide-[#f0efec] text-sm">
      {fila('Asistencia', info.attended === true ? 'Asistió' : info.attended === false ? 'No asistió' : 'Sin marcar')}
      {info.hasTest && fila('Prueba final', info.approved === true ? 'Aprobó' : info.approved === false ? 'No aprobó' : 'Sin marcar')}
      {fila('Certificado', info.certificate ? info.certificate.numero : info.blockReason ?? 'Aún no emitido')}
    </dl>
  </section>;
}
