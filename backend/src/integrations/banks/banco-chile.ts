import { normalizarInstitucionFinanciera } from '@cafecabra/shared';
import type { BancoParser, ComprobanteParseado } from './types';
import { comprobanteVacio, montoAEntero, ultimos4 } from './types';

const BANCO = normalizarInstitucionFinanciera('Banco de Chile');

export const bancoChile: BancoParser = {
  nombre: BANCO,

  detectaRemitente(remitente: string): boolean {
    const r = (remitente || '').toLowerCase();
    return r.includes('bancochile.cl') || r.includes('bancodechile');
  },

  detectaContenido(texto: string): boolean {
    return /bancochile|banco de chile/i.test(texto || '');
  },

  parsearTexto(texto: string): ComprobanteParseado {
    const limpio = texto.replace(/\s+/g, ' ').trim();
    const monto = montoAEntero(limpio.match(/Monto\s*\$?\s*([\d.]+)/i)?.[1] ?? null);
    // Nombre del pagador. Dos formatos de Banco de Chile: el aviso que recibe el destinatario
    // ("nuestro(a) cliente X ha efectuado") y el comprobante que recibe quien transfiere
    // ("Estimado(a): X Te informamos que has realizado").
    const nombreOrigen = (
      limpio.match(/Estimado\(a\):?\s+(.+?)\s+Te\s+informamos/i)?.[1]
      ?? limpio.match(/cliente\s+(.+?)\s+ha\s+efectuado/i)?.[1]
      ?? null
    )?.trim() || null;
    // Cuentas: el formato "Transferencia a terceros" trae bloques Origen/Destino con "Nº de Cuenta";
    // el aviso al destinatario trae la cuenta de destino tras "Cuenta destino ...".
    const bloqueOrigen = limpio.match(/Origen\s+(.*?)\s+Destino/i)?.[1] ?? '';
    const bloqueDestino = limpio.match(/Destino\s+(.*?)\s+(?:Monto|Banco)/i)?.[1] ?? '';
    const cuentaOrigen = bloqueOrigen.match(/N[ºo°]\s*de\s*Cuenta\s+([\d.\-]+)/i)?.[1] ?? null;
    const cuentaDestino = bloqueDestino.match(/N[ºo°]\s*de\s*Cuenta\s+([\d.\-]+)/i)?.[1]
      ?? limpio.match(/Cuenta\s+destino\b[^\d]*?([\d][\d.\-]{5,}[\d])/i)?.[1]
      ?? null;
    const transaccion = limpio.match(/Transacci[oó]n\s+([A-Z0-9]{10,})/i)?.[1]
      ?? limpio.match(/N[uú]mero\s+de\s+comprobante\s+([A-Z0-9]{10,})/i)?.[1]
      ?? null;
    return {
      banco: BANCO,
      monto,
      nombreOrigen,
      cuentaOrigenUlt4: ultimos4(cuentaOrigen),
      cuentaDestinoUlt4: ultimos4(cuentaDestino),
      transaccion,
    };
  },

  promptOCR(): string {
    return [
      'Eres un lector de comprobantes de transferencia bancaria chilenos.',
      'La imagen es un comprobante de transferencia de Banco de Chile.',
      'Devuelve EXCLUSIVAMENTE un JSON válido, sin texto adicional, con esta forma exacta:',
      '{"es_banco_chile": true|false, "monto": <entero en pesos sin puntos ni símbolos o null>,',
      '"cuenta_destino_ult4": "<últimos 4 dígitos de la cuenta destino o null>",',
      '"transaccion": "<código de transacción o null>"}',
      'El monto va sin puntos de miles ni signo peso (ej: 66349). Si no reconoces un dato, usa null.',
      'Si la imagen no es un comprobante de Banco de Chile, es_banco_chile debe ser false.',
    ].join(' ');
  },
};

export function parsearOCRBancoChile(json: Record<string, unknown>): ComprobanteParseado {
  if (!json || json.es_banco_chile === false) return { ...comprobanteVacio };
  return {
    banco: BANCO,
    monto: montoAEntero(json.monto != null ? String(json.monto) : null),
    nombreOrigen: typeof json.nombre_origen === 'string' ? json.nombre_origen.trim() || null : null,
    cuentaOrigenUlt4: null,
    cuentaDestinoUlt4: typeof json.cuenta_destino_ult4 === 'string' ? ultimos4(json.cuenta_destino_ult4) : null,
    transaccion: typeof json.transaccion === 'string' ? json.transaccion : null,
  };
}