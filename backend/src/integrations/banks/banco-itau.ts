import { normalizarInstitucionFinanciera } from '@cafecabra/shared';
import type { BancoParser, ComprobanteParseado } from './types';
import { comprobanteVacio, montoAEntero, ultimos4 } from './types';

const BANCO = normalizarInstitucionFinanciera('Banco Itaú');

// Correo "Itaú informa": lo envía Itaú (banco de ORIGEN) avisando que su cliente transfirió.
// Por eso los campos "Banco Destino" y "Numero Cuenta" del cuerpo corresponden al DESTINO
// (la cuenta de Café Cabra). El correo no trae la cuenta de origen ni el número de transacción;
// esos sí vienen en el pantallazo del cliente, que resuelve el OCR.
export const bancoItau: BancoParser = {
  nombre: BANCO,

  detectaRemitente(remitente: string): boolean {
    const r = (remitente || '').toLowerCase();
    return r.includes('itau.cl') || r.includes('@itau') || r.includes('bancoitau');
  },

  detectaContenido(texto: string): boolean {
    const t = texto || '';
    // Frase propia del aviso de Itaú, robusta incluso cuando el correo viene reenviado.
    return /ita[uú]/i.test(t) || /ha instruido una transferencia de fondos/i.test(t);
  },

  parsearTexto(texto: string): ComprobanteParseado {
    const limpio = texto.replace(/\s+/g, ' ').trim();
    const monto = montoAEntero(limpio.match(/Monto:?\s*\$?\s*([\d.]+)/i)?.[1] ?? null);
    // En este correo "Numero Cuenta" es la cuenta de destino (la de Café Cabra).
    const cuentaDestino = limpio.match(/N[uú]mero\s*(?:de\s*)?Cuenta:?\s*([\d.\-]+)/i)?.[1] ?? null;
    const nombreOrigen = (limpio.match(/Estimad[oa]\(?a?\)?:?\s+(.+?)\s+(?:Te\s+informamos|Hemos)/i)?.[1] ?? null)?.trim() || null;
    return {
      banco: BANCO,
      monto,
      nombreOrigen,
      cuentaOrigenUlt4: null,
      cuentaDestinoUlt4: ultimos4(cuentaDestino),
      transaccion: null,
    };
  },

  promptOCR(): string {
    return [
      'Eres un lector de comprobantes de transferencia bancaria chilenos.',
      'La imagen es un comprobante de transferencia de Banco Itaú.',
      'Devuelve EXCLUSIVAMENTE un JSON válido, sin texto adicional, con esta forma exacta:',
      '{"es_banco_itau": true|false, "monto": <entero en pesos sin puntos ni símbolos o null>,',
      '"cuenta_origen_ult4": "<últimos 4 dígitos de la cuenta de origen o null>",',
      '"cuenta_destino_ult4": "<últimos 4 dígitos de la cuenta de destino o null>",',
      '"transaccion": "<número de transacción o null>"}',
      'El monto va sin puntos de miles ni signo peso (ej: 66349). Si no reconoces un dato, usa null.',
      'Si la imagen no es un comprobante de Banco Itaú, es_banco_itau debe ser false.',
    ].join(' ');
  },
};

export function parsearOCRBancoItau(json: Record<string, unknown>): ComprobanteParseado {
  if (!json || json.es_banco_itau === false) return { ...comprobanteVacio };
  return {
    banco: BANCO,
    monto: montoAEntero(json.monto != null ? String(json.monto) : null),
    nombreOrigen: typeof json.nombre_origen === 'string' ? json.nombre_origen.trim() || null : null,
    cuentaOrigenUlt4: typeof json.cuenta_origen_ult4 === 'string' ? ultimos4(json.cuenta_origen_ult4) : null,
    cuentaDestinoUlt4: typeof json.cuenta_destino_ult4 === 'string' ? ultimos4(json.cuenta_destino_ult4) : null,
    transaccion: json.transaccion != null ? String(json.transaccion) : null,
  };
}