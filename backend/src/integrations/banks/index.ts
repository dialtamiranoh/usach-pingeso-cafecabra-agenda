import { bancoChile, parsearOCRBancoChile } from './banco-chile';
import { bancoItau, parsearOCRBancoItau } from './banco-itau';
import type { BancoParser } from './types';

// Itaú va antes que Banco de Chile: el aviso "Itaú informa" nombra a "Banco de Chile" como
// cuenta de destino, así que Itaú debe reconocerse primero por contenido para no confundirlos.
export const BANCOS: BancoParser[] = [bancoItau, bancoChile];

// Detecta el banco por remitente (correo directo) y, si no, por el contenido del cuerpo
// (correo reenviado: el remitente ya no es el banco, pero el comprobante va dentro).
export function detectarBanco(remitente: string, texto: string): BancoParser | null {
  return BANCOS.find(b => b.detectaRemitente(remitente))
    ?? BANCOS.find(b => b.detectaContenido(texto))
    ?? null;
}

export { bancoChile, parsearOCRBancoChile, bancoItau, parsearOCRBancoItau };
export type { BancoParser, ComprobanteParseado } from './types';