import type { ReactNode } from 'react';
import { Modal } from './Modal';
import { Alert } from './Alert';
import { ActionButton, type ActionVariant } from './ActionButton';
import { btnUtil } from './buttonStyles';

// Modal de confirmación (action modal de HyperUI: hyperui.dev/components/application/modals).
// Pregunta antes de una acción y resuelve con Confirmar / Cancelar. Si la acción está en curso
// (busy) bloquea el cierre y deshabilita los botones. Para acciones destructivas usa danger,
// que muestra el mensaje como alerta de advertencia.
//
// Uso:
//   <ConfirmModal open={abierto} title="Cerrar inscripciones"
//     message="El evento dejará de aceptar inscripciones y saldrá del catálogo."
//     confirmVariant="desactivar" confirmLabel="Sí, cerrar" danger
//     busy={guardando} onConfirm={cerrar} onCancel={() => setAbierto(false)} />

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmVariant?: ActionVariant;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open, title, message, confirmVariant = 'guardar', confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar', danger = false, busy = false, onConfirm, onCancel,
}: ConfirmModalProps) {
  if (!open) return null;
  return (
    <Modal
      titleId="confirm-modal-title"
      title={title}
      onClose={onCancel}
      busy={busy}
      maxWidth="max-w-md"
      closeLabel={cancelLabel}
      footer={<>
        <button type="button" className={btnUtil} disabled={busy} onClick={onCancel}>{cancelLabel}</button>
        <ActionButton variant={confirmVariant} label={busy ? 'Procesando...' : confirmLabel} disabled={busy} onClick={onConfirm} />
      </>}
    >
      {danger
        ? <Alert variant="warning">{message}</Alert>
        : <p className="text-sm leading-relaxed text-[#111111]">{message}</p>}
    </Modal>
  );
}
