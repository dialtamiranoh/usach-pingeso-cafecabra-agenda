import { useEffect, useRef, type ReactNode } from 'react';
import { FaXmark } from 'react-icons/fa6';

// Modal reutilizable, estilo HyperUI (hyperui.dev/components/application-ui/overlays/modals):
// <dialog> nativo con header fijo (titulo + subtitulo + boton cerrar), cuerpo con scroll propio y
// footer opcional fijo. Mientras una accion esta en curso (busy), bloquea el cierre por ESC o backdrop.
//
// Dos modos de uso:
//  - Montado = abierto (default): se renderiza solo cuando corresponde mostrarlo.
//      <Modal titleId="x" title="Detalle" onClose={onClose} busy={pending}>...</Modal>
//  - Controlado: el modal vive siempre y se abre/cierra con `open` (selectores con boton disparador).
//      <Modal open={open} onClose={() => setOpen(false)} titleId="x" title="..." footer={...}>...</Modal>

interface ModalProps {
  titleId: string;
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  open?: boolean;
  busy?: boolean;
  closeLabel?: string;
  maxWidth?: string;
  footer?: ReactNode;
  children: ReactNode;
}

export function Modal({ titleId, title, subtitle, onClose, open = true, busy = false, closeLabel = 'Cerrar', maxWidth = 'max-w-2xl', footer, children }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);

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
        <div className={`space-y-5 overflow-y-auto p-4 sm:p-6${footer ? ' min-h-0 flex-1' : ''}`}>
          {children}
        </div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-[#e5e5e5] bg-white px-4 py-3 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </dialog>
  );
}
