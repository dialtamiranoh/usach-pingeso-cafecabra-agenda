import { bancoChile, parsearOCRBancoChile } from './banco-chile';
import type { BancoParser } from './types';

export const BANCOS: BancoParser[] = [bancoChile];

// Detecta el banco por remitente (correo directo) y, si no, por el contenido del cuerpo
// (correo reenviado: el remitente ya no es el banco, pero el comprobante va dentro).
export function detectarBanco(remitente: string, texto: string): BancoParser | null {
  return BANCOS.find(b => b.detectaRemitente(remitente))
    ?? BANCOS.find(b => b.detectaContenido(texto))
    ?? null;
}

export { bancoChile, parsearOCRBancoChile };
export type { BancoParser, ComprobanteParseado } from './types';