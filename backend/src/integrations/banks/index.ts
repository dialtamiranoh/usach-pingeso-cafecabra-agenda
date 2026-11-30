import { bancoChile, parsearOCRBancoChile } from './banco-chile';
import type { BancoParser } from './types';

// Registro de bancos soportados. Para sumar uno nuevo: crear su archivo que implemente
// BancoParser y agregarlo a esta lista.
export const BANCOS: BancoParser[] = [bancoChile];

export function detectarBancoPorRemitente(remitente: string): BancoParser | null {
  return BANCOS.find(b => b.detectaRemitente(remitente)) ?? null;
}

export { bancoChile, parsearOCRBancoChile };
export type { BancoParser, ComprobanteParseado } from './types';