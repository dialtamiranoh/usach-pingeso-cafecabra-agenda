// Clases de boton compartidas, estilo HyperUI (hyperui.dev/components/application-ui/elements/buttons).
// Fuente unica de verdad para los botones y enlaces del panel que no pasan por <ActionButton>
// (por ejemplo <a> de descarga, o botones con icono y label a medida).
//
// Uso:  <button className={btnPrimario}>...</button>
//       <a className={btnUtil} href="...">...</a>

// Accion principal (negro de marca).
export const btnPrimario = 'inline-flex items-center justify-center gap-2 rounded-md bg-[#111111] px-3 py-1.5 text-sm font-medium !text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-50';

// Accion secundaria (contorno).
export const btnUtil = 'inline-flex items-center justify-center gap-2 rounded-md border border-[#d4d4d4] px-3 py-1.5 text-sm font-medium text-[#111111] transition-colors hover:bg-[#f5f5f4] disabled:cursor-not-allowed disabled:opacity-50';

// Controles de formulario/carga (algo mas altos, se adaptan al ancho disponible). Base sin color
// de texto ni hover: varios usos lo concatenan con ' bg-black text-white' para la variante negra.
export const btnForm = 'inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-md border border-[#d4d4d4] px-3 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50';
