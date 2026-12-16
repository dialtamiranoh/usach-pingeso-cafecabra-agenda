// Contrato que implementa cada banco soportado por la conciliación. Permite sumar bancos
// nuevos sin tocar el flujo: basta agregar un archivo que implemente BancoParser y registrarlo.

export interface ComprobanteParseado {
  banco: string | null;
  monto: number | null;
  nombreOrigen: string | null;
  cuentaOrigenUlt4: string | null;
  cuentaDestinoUlt4: string | null;
  transaccion: string | null;
}

export interface BancoParser {
  nombre: string;
  detectaRemitente(remitente: string): boolean;
  // ¿El cuerpo contiene un comprobante de este banco? (sirve cuando el cliente REENVÍA el correo,
  // porque ahí el remitente ya no es el banco pero el comprobante va dentro del cuerpo).
  detectaContenido(texto: string): boolean;
  parsearTexto(texto: string): ComprobanteParseado;
  promptOCR(): string;
}

export const comprobanteVacio: ComprobanteParseado = {
  banco: null, monto: null, nombreOrigen: null, cuentaOrigenUlt4: null, cuentaDestinoUlt4: null, transaccion: null,
};

// Extrae los últimos 4 dígitos numéricos de un número de cuenta, ignorando guiones y puntos.
export function ultimos4(cuenta: string | null | undefined): string | null {
  if (!cuenta) return null;
  const digitos = cuenta.replace(/\D/g, '');
  return digitos.length >= 4 ? digitos.slice(-4) : null;
}

// Convierte un monto en texto chileno ("$32.237", "66349") a entero en pesos.
export function montoAEntero(texto: string | null | undefined): number | null {
  if (!texto) return null;
  const digitos = texto.replace(/[^\d]/g, '');
  if (!digitos) return null;
  const valor = Number(digitos);
  return Number.isFinite(valor) && valor > 0 ? valor : null;
}