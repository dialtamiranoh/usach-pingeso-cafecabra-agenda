import { useEffect, useRef, type ReactNode } from 'react';
import { FaXmark } from 'react-icons/fa6';

// Modal de detalle reutilizable, estilo HyperUI (hyperui.dev/components/application-ui/overlays/modals):
// <dialog> nativo con header fijo (titulo + subtitulo + boton cerrar) y cuerpo con scroll propio.
// Mientras una accion esta en curso (busy), bloquea el cierre por ESC o backdrop.
//
// Uso:  <Modal titleId="detalle-title" title="Detalle" onClose={onClose} busy={pending}>
//         <dl>...</dl>
//       </Modal>

interface ModalProps {
  titleId: string;
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  busy?: boolean;
  closeLabel?: string;
  maxWidth?: string;
  children: ReactNode;
}

export function Modal({ titleId, title, subtitle, onClose, busy = false, closeLabel = 'Cerrar', maxWidth = 'max-w-2xl', children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={event => { if (busy) event.preventDefault(); }}
      className={`m-auto w-[calc(100%-2rem)] ${maxWidth} rounded-lg bg-white p-0 backdrop:bg-black/50`}
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-[#e5e5e5] bg-white px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-[#111111]">{title}</h2>
            {subtitle && <div className="text-sm text-[#6b6b6b] [overflow-wrap:anywhere]">{subtitle}</div>}
          </div>
          <button
            type="button"
            aria-label={closeLabel}
            disabled={busy}
            onClick={() => dialog.current?.close()}
            className="flex size-11 shrink-0 items-center justify-center rounded-md p-1 text-[#6b6b6b] transition-colors hover:bg-[#f5f5f4] disabled:opacity-50"
          >
            <FaXmark aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="space-y-5 overflow-y-auto p-4 sm:p-6">
          {children}
        </div>
      </div>
    </dialog>
  );
}
