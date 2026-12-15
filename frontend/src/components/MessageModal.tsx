import { useEffect, type ReactNode } from 'react';
import { Modal } from './Modal';
import { Alert } from './Alert';
import { btnPrimario } from './buttonStyles';

// Modal de resultado (action modal de HyperUI + alerta). Muestra el OK o el error de una acción.
// El éxito se cierra solo tras unos segundos (y el usuario igual puede cerrarlo); el error
// permanece hasta que el usuario lo cierra, para que no se pierda.
//
// Uso:
//   <MessageModal open={!!msg} variant="success" message={msg} onClose={() => setMsg('')} />
//   <MessageModal open={!!error} variant="error" message={error} onClose={() => setError('')} />

interface MessageModalProps {
  open: boolean;
  variant: 'success' | 'error';
  title?: string;
  message: ReactNode;
  onClose: () => void;
  autoCloseMs?: number; // 0 = no cerrar solo; por defecto 4000 en éxito, 0 en error
}

export function MessageModal({ open, variant, title, message, onClose, autoCloseMs }: MessageModalProps) {
  const ms = autoCloseMs ?? (variant === 'success' ? 4000 : 0);
  useEffect(() => {
    if (!open || ms <= 0) return;
    const temporizador = window.setTimeout(onClose, ms);
    return () => window.clearTimeout(temporizador);
  }, [open, ms, onClose]);

  if (!open) return null;
  return (
    <Modal
      titleId="message-modal-title"
      title={title ?? (variant === 'success' ? 'Listo' : 'Hubo un problema')}
      onClose={onClose}
      maxWidth="max-w-md"
      closeLabel="Entendido"
      footer={<button type="button" className={btnPrimario} onClick={onClose}>Entendido</button>}
    >
      <Alert variant={variant}>{message}</Alert>
    </Modal>
  );
}
