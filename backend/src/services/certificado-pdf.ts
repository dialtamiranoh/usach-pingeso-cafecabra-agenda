import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import qrcode from 'qrcode-generator';
import type { AdminCertificate } from '@cafecabra/shared';
import { fechaChile, formatearFecha } from './certificados';

// Diseño GENÉRICO provisional. Cuando llegue la plantilla definitiva (.psd) solo hay que
// reemplazar esta función: el resto del sistema solo necesita que reciba el certificado y
// devuelva los bytes del PDF.

const NEGRO = rgb(0.067, 0.067, 0.067);
const GRIS = rgb(0.42, 0.42, 0.42);
const ACENTO = rgb(0.902, 0.733, 0.031); // #e6bb08

// Las fuentes estándar de PDF solo cubren WinAnsi (tildes y ñ incluidas). Un carácter fuera de
// ese rango haría fallar la generación, así que se degrada: sin diacríticos o, en último caso, "?".
function seguro(font: PDFFont, texto: string): string {
  let salida = '';
  for (const ch of texto.replace(/\s+/g, ' ').trim().normalize('NFC')) {
    try { font.encodeText(ch); salida += ch; } catch {
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      try { font.encodeText(base); salida += base; } catch { salida += '?'; }
    }
  }
  return salida;
}

function ajustar(font: PDFFont, texto: string, ancho: number, max: number, min: number): number {
  let size = max;
  while (size > min && font.widthOfTextAtSize(texto, size) > ancho) size -= 1;
  return size;
}

function envolver(font: PDFFont, texto: string, size: number, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = '';
  for (const palabra of texto.split(' ')) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (actual && font.widthOfTextAtSize(prueba, size) > ancho) { lineas.push(actual); actual = palabra; } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

export async function renderCertificadoPdf(cert: AdminCertificate, urlVerificacion?: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const emitido = new Date(cert.issuedAt * 1000);
  pdf.setTitle(`Certificado ${cert.numero}`);
  pdf.setAuthor('Café Cabra Escuela');
  pdf.setSubject(`Certificado de participación: ${cert.course}`);
  pdf.setCreator('Café Cabra Agenda');
  pdf.setProducer('Café Cabra Agenda');
  pdf.setCreationDate(emitido);
  pdf.setModificationDate(emitido);

  const W = 841.89, H = 595.28; // A4 horizontal
  const page = pdf.addPage([W, H]);
  const [normal, negrita, serifNegrita, serifCursiva] = await Promise.all([
    pdf.embedFont(StandardFonts.Helvetica), pdf.embedFont(StandardFonts.HelveticaBold),
    pdf.embedFont(StandardFonts.TimesRomanBold), pdf.embedFont(StandardFonts.TimesRomanBoldItalic),
  ]);
  const centrado = (texto: string, y: number, font: PDFFont, size: number, color = NEGRO) => {
    const t = seguro(font, texto);
    page.drawText(t, { x: (W - font.widthOfTextAtSize(t, size)) / 2, y, size, font, color });
  };
  const ancho = W - 160;

  // Marco
  page.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: NEGRO, borderWidth: 2 });
  page.drawRectangle({ x: 30, y: 30, width: W - 60, height: H - 60, borderColor: ACENTO, borderWidth: 1.2 });

  // Encabezado
  centrado('CAFÉ CABRA ESCUELA', H - 88, negrita, 14);
  page.drawRectangle({ x: W / 2 - 30, y: H - 102, width: 60, height: 3, color: ACENTO });
  centrado('CERTIFICADO DE PARTICIPACIÓN', H - 164, serifNegrita, 34);

  // Participante
  centrado('Se otorga el presente certificado a', H - 214, normal, 14, GRIS);
  const nombre = seguro(serifCursiva, cert.attendee);
  const sizeNombre = ajustar(serifCursiva, nombre, ancho, 40, 18);
  const anchoNombre = serifCursiva.widthOfTextAtSize(nombre, sizeNombre);
  page.drawText(nombre, { x: (W - anchoNombre) / 2, y: H - 269, size: sizeNombre, font: serifCursiva, color: NEGRO });
  const anchoLinea = Math.min(Math.max(anchoNombre + 40, 280), ancho);
  page.drawLine({ start: { x: (W - anchoLinea) / 2, y: H - 282 }, end: { x: (W + anchoLinea) / 2, y: H - 282 }, thickness: 0.8, color: ACENTO });

  // Curso
  centrado('por haber completado satisfactoriamente el curso', H - 322, normal, 14, GRIS);
  const curso = seguro(negrita, cert.course);
  let sizeCurso = 22, lineas = envolver(negrita, curso, sizeCurso, ancho);
  while (lineas.length > 2 && sizeCurso > 12) { sizeCurso -= 2; lineas = envolver(negrita, curso, sizeCurso, ancho); }
  let y = H - 359;
  for (const linea of lineas) { centrado(linea, y, negrita, sizeCurso); y -= sizeCurso + 6; }
  centrado(`Realizado ${cert.dateText}`, y - 14, normal, 14, GRIS);

  // Pie
  page.drawText(seguro(negrita, `N° ${cert.numero}`), { x: 60, y: 62, size: 11, font: negrita, color: NEGRO });
  const emision = seguro(normal, `Emitido el ${formatearFecha(fechaChile(emitido))}`);
  page.drawText(emision, { x: W - 60 - normal.widthOfTextAtSize(emision, 11), y: 62, size: 11, font: normal, color: GRIS });
  if (urlVerificacion) {
    dibujarQr(page, urlVerificacion, W / 2 - 50, 50, 100);
    let host = urlVerificacion; try { host = new URL(urlVerificacion).host; } catch { /* se deja la URL completa */ }
    centrado(`Comprueba la validez con el código QR o en ${host}/verificar`, 38, normal, 8.5, GRIS);
  } else centrado('La validez de este certificado puede comprobarse con su número en Café Cabra Escuela.', 44, normal, 8.5, GRIS);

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
