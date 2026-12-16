import { normalizarInstitucionFinanciera } from '@cafecabra/shared';
import type { ComprobanteParseado } from './types';
import { montoAEntero, ultimos4 } from './types';

type VisionRunner = (model: string, inputs: { image: number[]; prompt: string; max_tokens?: number }) => Promise<{ response?: string }>;

const MODELO_VISION = '@cf/meta/llama-3.2-11b-vision-instruct';

// Bancos que el OCR intenta identificar en el pantallazo. Para sumar uno nuevo basta agregar su
// nombre aquí; la normalización deja el nombre canónico que usa la conciliación.
const BANCOS_OCR = ['Banco de Chile', 'Banco Itaú'];

// OCR genérico: el pantallazo identifica su propio banco de origen, así que un solo prompt sirve
// para todos los bancos soportados (los pantallazos suelen llegar reenviados desde un correo
// personal, donde ni el remitente ni el cuerpo delatan el banco).
export async function ocrComprobante(ai: Ai, imagen: Uint8Array): Promise<ComprobanteParseado | null> {
  try {
    const run = ai.run.bind(ai) as unknown as VisionRunner;
    const salida = await run(MODELO_VISION, {
      image: Array.from(imagen),
      prompt: promptGenerico(),
      max_tokens: 512,
    });
    const json = extraerJSON(salida?.response ?? '');
    return json ? parsearOCRGenerico(json) : null;
  } catch (error) {
    console.error('Error en OCR de comprobante', error);
    return null;
  }
}

function promptGenerico(): string {
  return [
    'Eres un lector de comprobantes de transferencia bancaria chilenos.',
    'La imagen es un comprobante o pantallazo de una transferencia de dinero.',
    'Para identificar el banco de ORIGEN (desde donde SALIÓ el dinero), fíjate PRIMERO en el logo o la marca que aparece en la parte superior del comprobante: ese logo es el del banco de origen (por ejemplo "itaú" naranjo es Banco Itaú).',
    'Un comprobante tiene dos partes: el ORIGEN (quien envía, bajo "Desde", "Origen" o "Cuenta de origen") y el DESTINO (quien recibe, bajo "Para", "Destino" o "Destinatario").',
    'MUY IMPORTANTE: el banco que debes informar es el del ORIGEN. Si un nombre de banco aparece solamente en la parte "Para" o "Destino" (y no en el logo superior), ese es el banco de DESTINO y NO debes informarlo como banco de origen.',
    `El banco de origen debe ser uno de estos: ${BANCOS_OCR.join(', ')}, u "Otro".`,
    'Devuelve EXCLUSIVAMENTE un JSON válido, sin texto adicional, con esta forma exacta:',
    '{"banco": "<banco de ORIGEN segun el logo superior, o Otro>", "monto": <entero en pesos sin puntos ni símbolos o null>,',
    '"cuenta_origen_ult4": "<últimos 4 dígitos de la cuenta que aparece en Desde u Origen, o null>",',
    '"cuenta_destino_ult4": "<últimos 4 dígitos de la cuenta que aparece en Para o Destino, o null>",',
    '"transaccion": "<número o código de transacción o null>"}',
    'El monto va sin puntos de miles ni signo peso (ej: 66349). Si no reconoces un dato, usa null.',
  ].join(' ');
}

function parsearOCRGenerico(json: Record<string, unknown>): ComprobanteParseado {
  const bancoTexto = typeof json.banco === 'string' ? json.banco.trim() : '';
  const banco = bancoTexto && !/^otro$/i.test(bancoTexto) ? normalizarInstitucionFinanciera(bancoTexto) : null;
  return {
    banco,
    monto: montoAEntero(json.monto != null ? String(json.monto) : null),
    nombreOrigen: typeof json.nombre_origen === 'string' ? json.nombre_origen.trim() || null : null,
    cuentaOrigenUlt4: typeof json.cuenta_origen_ult4 === 'string' ? ultimos4(json.cuenta_origen_ult4) : null,
    cuentaDestinoUlt4: typeof json.cuenta_destino_ult4 === 'string' ? ultimos4(json.cuenta_destino_ult4) : null,
    transaccion: json.transaccion != null ? String(json.transaccion) : null,
  };
}

function extraerJSON(texto: string): Record<string, unknown> | null {
  const match = texto.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try { return JSON.parse(match[0]) as Record<string, unknown>; } catch { return null; }
}