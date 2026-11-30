import type { ComprobanteParseado } from './types';
import { bancoChile, parsearOCRBancoChile } from './banco-chile';

type VisionRunner = (model: string, inputs: { image: number[]; prompt: string; max_tokens?: number }) => Promise<{ response?: string }>;

const MODELO_VISION = '@cf/meta/llama-3.2-11b-vision-instruct';

export async function ocrComprobanteBancoChile(ai: Ai, imagen: Uint8Array): Promise<ComprobanteParseado | null> {
  try {
    const run = ai.run.bind(ai) as unknown as VisionRunner;
    const salida = await run(MODELO_VISION, {
      image: Array.from(imagen),
      prompt: bancoChile.promptOCR(),
      max_tokens: 512,
    });
    const json = extraerJSON(salida?.response ?? '');
    return json ? parsearOCRBancoChile(json) : null;
  } catch (error) {
    console.error('Error en OCR de comprobante', error);
    return null;
  }
}

function extraerJSON(texto: string): Record<string, unknown> | null {
  const match = texto.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try { return JSON.parse(match[0]) as Record<string, unknown>; } catch { return null; }
}