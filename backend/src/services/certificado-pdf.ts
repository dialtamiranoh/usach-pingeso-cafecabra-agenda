import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import qrcode from 'qrcode-generator';
import type { AdminCertificate } from '@cafecabra/shared';
import { fechaChile } from './certificados';
import { FONDO_CERTIFICADO_PNG, FUENTE_FECHA, FUENTE_FIRMA, FUENTE_TITULO } from '../assets/certificado-diseno';

// Diseño del certificado (PSD de Café Cabra Escuela): fondo en imagen y encima solo lo que cambia
// en cada certificado (participante, curso, fecha, número y QR). Las medidas vienen del PSD,
// que mide 4872 x 3444 px: aquí se convierten a la página A4 horizontal.
const PSD_ANCHO = 4872;
const NEGRO = rgb(0.067, 0.067, 0.067);
const LINEA = rgb(0.078, 0.078, 0.078);
const CENTRO_X = 2430; // eje de los textos centrados (px del PSD)
const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];

// Textos fijos de las firmas, tal como están en el PSD.
const FIRMAS = [
  { texto: 'NICOLÁS LAZO P. , DIRECTOR', linea: { x1: 1198, x2: 2083, y: 2588 }, base: 2670 },
  { texto: 'NICOLÁS LAZO P. , INSTRUCTOR', linea: { x1: 2913, x2: 3798, y: 2582 }, base: 2664 },
] as const;

type Letra = { base: string };

// Parte el texto en letras. Las que la tipografía no trae se degradan (sin tilde, o "?") para que nunca falle la generación.
function letras(font: PDFFont, texto: string): Letra[] {
  const soportados = new Set(font.getCharacterSet());
  const salida: Letra[] = [];
  for (const ch of texto.replace(/\s+/g, ' ').trim().normalize('NFC')) {
    const base = soportados.has(ch.codePointAt(0)!) ? ch : ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    salida.push({ base: base && soportados.has(base.codePointAt(0)!) ? base : soportados.has(63) ? '?' : ' ' });
  }
  return salida;
}

// Ancho de un texto con espaciado entre letras ("tracking", en milésimas de em como en Photoshop).
function anchoTexto(font: PDFFont, letrasTexto: Letra[], size: number, tracking: number): number {
  return letrasTexto.reduce((suma, l) => suma + font.widthOfTextAtSize(l.base, size), 0) + Math.max(0, letrasTexto.length - 1) * size * tracking / 1000;
}

export async function renderCertificadoPdf(cert: AdminCertificate, urlVerificacion?: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const emitido = new Date(cert.issuedAt * 1000);
  pdf.setTitle(`Certificado ${cert.numero}`);
  pdf.setAuthor('Café Cabra Escuela');
  pdf.setSubject(`Certificado de reconocimiento: ${cert.course}`);
  pdf.setCreator('Café Cabra Agenda');
  pdf.setProducer('Café Cabra Agenda');
  pdf.setCreationDate(emitido);
  pdf.setModificationDate(emitido);

  const W = 841.89, H = 595.28; // A4 horizontal
  const K = W / PSD_ANCHO;
  const px = (valor: number) => valor * K;
  const yPdf = (valorDesdeArriba: number) => H - valorDesdeArriba * K;

  const page = pdf.addPage([W, H]);
  const [fondo, titulo, firma, fecha] = await Promise.all([
    pdf.embedPng(FONDO_CERTIFICADO_PNG),
    pdf.embedFont(FUENTE_TITULO, { subset: true }),
    pdf.embedFont(FUENTE_FIRMA, { subset: true }),
    pdf.embedFont(FUENTE_FECHA, { subset: true }),
  ]);
  page.drawImage(fondo, { x: 0, y: 0, width: W, height: H });
  // El fondo exportado trae una raya vertical suelta junto a la firma de la izquierda: se tapa.
  page.drawRectangle({ x: px(1160), y: yPdf(2670), width: px(50), height: px(190), color: rgb(1, 1, 1) });

  // Dibuja un texto centrado en `centro` (px del PSD) con su línea base en `base` (px desde arriba).
  // Si no cabe en `maxAncho`, reduce el tamaño hasta `minSize`.
  function texto(valor: string, font: PDFFont, { size, minSize, tracking, base, centro = CENTRO_X, maxAncho = 3400, color = NEGRO }:
    { size: number; minSize: number; tracking: number; base: number; centro?: number; maxAncho?: number; color?: ReturnType<typeof rgb> }) {
    const t = letras(font, valor);
    let tamano = size;
    while (tamano > minSize && anchoTexto(font, t, px(tamano), tracking) > px(maxAncho)) tamano -= 2;
    const pt = px(tamano), y = yPdf(base);
    let x = px(centro) - anchoTexto(font, t, pt, tracking) / 2;
    for (const l of t) {
      page.drawText(l.base, { x, y, size: pt, font, color });
      const ancho = font.widthOfTextAtSize(l.base, pt);
      x += ancho + pt * tracking / 1000;
    }
  }

  texto(cert.attendee.toLocaleUpperCase('es'), titulo, { size: 250, minSize: 100, tracking: 90, base: 1454 });
  texto(cert.course.toLocaleUpperCase('es'), titulo, { size: 150, minSize: 60, tracking: 90, base: 1872 });
  const [anio, mes] = fechaChile(emitido).split('-');
  texto(`${MESES[Number(mes) - 1]} / ${anio}`, fecha, { size: 83.33, minSize: 60, tracking: 50, base: 2337, centro: 2434 });

  for (const f of FIRMAS) {
    page.drawRectangle({ x: px(f.linea.x1), y: yPdf(f.linea.y + 12), width: px(f.linea.x2 - f.linea.x1), height: px(12), color: LINEA });
    texto(f.texto, firma, { size: 66.67, minSize: 50, tracking: 90, base: f.base, centro: (f.linea.x1 + f.linea.x2) / 2, maxAncho: f.linea.x2 - f.linea.x1 + 120 });
  }

  // Verificación: QR con el número debajo.
  texto(`N° ${cert.numero}`, firma, { size: 50, minSize: 40, tracking: 60, base: 3262, centro: 2430, maxAncho: 900, color: NEGRO });
  if (urlVerificacion) {
    dibujarQr(page, urlVerificacion, px(2430 - 235), yPdf(2720 + 470), px(470));
    texto('Escanea el QR para verificar este certificado', fecha, { size: 38, minSize: 28, tracking: 10, base: 3328, centro: 2430, maxAncho: 1150, color: NEGRO });
  }

  return pdf.save();
}

function dibujarQr(page: PDFPage, texto: string, x: number, y: number, tam: number) {
  const qr = qrcode(0, 'M'); qr.addData(texto); qr.make();
  const n = qr.getModuleCount(), paso = tam / (n + 8); // 4 módulos de margen blanco por lado (mínimo del estándar)
  page.drawRectangle({ x, y, width: tam, height: tam, color: rgb(1, 1, 1) });
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (qr.isDark(r, c)) page.drawRectangle({ x: x + (c + 4) * paso, y: y + tam - (r + 5) * paso, width: paso + 0.05, height: paso + 0.05, color: NEGRO });
  }
}
