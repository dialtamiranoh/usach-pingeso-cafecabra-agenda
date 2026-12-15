import { ImageCarousel } from '../../components/ImageCarousel';
import { availableCatalogSessions, formatPrice, type CatalogItem } from './catalog-data';
import { FaArrowRightLong } from 'react-icons/fa6';

// Cupos disponibles sumando los asientos restantes de las ediciones ofrecidas. Si alguna no tiene
// tope (remainingSeats = Infinity) se muestra sin numero.
function etiquetaCupos(item: CatalogItem): string {
  const cupos = availableCatalogSessions(item).reduce((total, sesion) => total + sesion.remainingSeats, 0);
  if (!Number.isFinite(cupos)) return 'Cupos disponibles';
  return cupos === 1 ? '1 cupo disponible' : `${cupos} cupos disponibles`;
}

// Tarjeta de curso del catalogo publico (HyperUI Product Card adaptada):
// imagen con badge de cupos, titulo + precio, bajada y boton de accion.
export function CourseCard({ item, onSelect }: { item: CatalogItem; onSelect: (item: CatalogItem) => void }) {
  return (
    <article data-testid="course-card" className="group flex flex-col overflow-hidden rounded-xl border border-[#e5e5e5] bg-white transition-shadow hover:shadow-md">
      <div className="relative">
        <ImageCarousel images={item.images} title={item.title} className="course-image" />
        <span className="absolute left-3 top-3 rounded-full bg-[#e6bb08] px-3 py-1 text-xs font-semibold text-[#111111]">{etiquetaCupos(item)}</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-[#6b6b6b]">{item.type}</p>
            <h3 className="mt-0.5 text-base font-semibold text-[#111111]">{item.title}</h3>
          </div>
          <p className="shrink-0 text-base font-semibold text-[#111111]">{item.requiresPayment ? formatPrice(item.price) : 'Entrada Liberada'}</p>
        </div>
        <p className="line-clamp-2 text-sm leading-relaxed text-[#6b6b6b]">{item.description.split('\n')[0]}</p>
        <button
          type="button"
          onClick={() => onSelect(item)}
          className="mt-auto inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#111111] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#e6bb08] hover:text-[#111111]"
        >
          {item.action} <FaArrowRightLong aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
