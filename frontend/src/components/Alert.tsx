import type { ReactNode } from 'react';
import type { IconType } from 'react-icons';
import { FaCircleCheck, FaCircleExclamation, FaCircleInfo, FaTriangleExclamation } from 'react-icons/fa6';

// Alerta reutilizable, estilo HyperUI (hyperui.dev/components/application-ui/alerts):
// caja con borde lateral de acento, icono Font Awesome y texto. Reemplaza los
// <p role="alert"> / <p role="status"> sueltos del panel para unificar el lenguaje visual.
//
// Uso:  <Alert variant="error">{error}</Alert>
//       <Alert variant="success">{mensaje}</Alert>
//       <Alert variant="info" title="Revisa la transferencia">Detalle...</Alert>

export type AlertVariant = 'error' | 'success' | 'info' | 'warning';

const TONO: Record<AlertVariant, { caja: string; icono: string; Icon: IconType; rol: 'alert' | 'status' }> = {
  error:   { caja: 'border-[#b3261e] bg-[#fbeae9] text-[#8f1e18]', icono: 'text-[#b3261e]', Icon: FaCircleExclamation, rol: 'alert' },
  success: { caja: 'border-[#1a7f37] bg-[#e7f4ea] text-[#156a2d]', icono: 'text-[#1a7f37]', Icon: FaCircleCheck,       rol: 'status' },
  info:    { caja: 'border-[#1d4ed8] bg-[#e6effc] text-[#1d4ed8]', icono: 'text-[#1d4ed8]', Icon: FaCircleInfo,        rol: 'status' },
  warning: { caja: 'border-[#7a6200] bg-[#fdf3c9] text-[#7a6200]', icono: 'text-[#7a6200]', Icon: FaTriangleExclamation, rol: 'alert' },
};

interface AlertProps {
  variant: AlertVariant;
  title?: string;
  children: ReactNode;
  className?: string;
}

export function Alert({ variant, title, children, className = '' }: AlertProps) {
  const t = TONO[variant];
  return (
    <div role={t.rol} className={`flex gap-2 rounded-md border-s-4 ${t.caja} px-3 py-2 text-sm ${className}`}>
      <t.Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${t.icono}`} />
      <div className="min-w-0">
        {title && <strong className="block font-medium">{title}</strong>}
        <div className={title ? 'mt-1' : ''}>{children}</div>
      </div>
    </div>
  );
}