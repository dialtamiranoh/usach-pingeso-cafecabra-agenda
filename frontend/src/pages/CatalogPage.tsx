import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CatalogItem } from '../features/catalog/catalog-data';
import { primeraFechaCatalogo } from '../features/catalog/catalog-data';
import { HeroVideo } from '../components/HeroVideo';
import { CourseCard } from '../features/catalog/CourseCard';
import { FaArrowRightLong } from 'react-icons/fa6';
import { CourseCardSkeleton } from '../components/Skeleton';

type Orden = 'proximos' | 'precio-asc' | 'precio-desc' | 'nombre';

export function CatalogPage({ items: catalogItems, loading, error, retry }: { items: CatalogItem[]; loading: boolean; error: string; retry: () => void }) {
  const navigate = useNavigate();
  const [tipo, setTipo] = useState('Todos');
  const [orden, setOrden] = useState<Orden>('proximos');

  // Tipos presentes en el catálogo, para armar el filtro (más la opción "Todos").
  const tipos = useMemo(() => ['Todos', ...Array.from(new Set(catalogItems.map(i => i.type)))], [catalogItems]);

  // Filtra por tipo y ordena según el criterio elegido. Todo en memoria: el catálogo ya viene cargado.
  const visibles = useMemo(() => {
    const filtrados = tipo === 'Todos' ? catalogItems : catalogItems.filter(i => i.type === tipo);
    const copia = [...filtrados];
    switch (orden) {
      case 'precio-asc': return copia.sort((a, b) => a.price - b.price);
      case 'precio-desc': return copia.sort((a, b) => b.price - a.price);
      case 'nombre': return copia.sort((a, b) => a.title.localeCompare(b.title, 'es'));
      default: return copia.sort((a, b) => primeraFechaCatalogo(a).localeCompare(primeraFechaCatalogo(b)));
    }
  }, [catalogItems, tipo, orden]);

  return (
    <main id="contenido">
      <section className="hero" id="inicio" aria-labelledby="hero-title">
        <div className="container hero-inner">
          <div><p className="eyebrow">CAFÉ CABRA, ESCUELA</p><h1 id="hero-title">Aprende el arte<br />del café.</h1><p className="hero-description">Descubre nuestros cursos y experiencias de café de especialidad. Aprende, practica y comparte tu pasión por el café.</p><a className="button button-dark" href="#cursos">Explorar cursos <FaArrowRightLong aria-hidden="true" /></a></div>
          <HeroVideo />
        </div>
      </section>
      <section className="catalog container" id="cursos" aria-labelledby="catalog-title">
        <div className="section-heading"><h2 id="catalog-title">Cursos y eventos</h2><span aria-hidden="true">01 /</span></div>
        <p className="section-description">Descubre nuestras experiencias y aprende nuevas técnicas junto a expertos del café.</p>

        {!loading && !error && catalogItems.length > 0 && (
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            {/* Filtro por tipo: Button Group de HyperUI. En mobile se puede desplazar en horizontal. */}
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              <div className="inline-flex gap-1 rounded-lg border border-[#e5e5e5] bg-[#f5f5f4] p-1">
                {tipos.map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTipo(t)}
                    className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
                      tipo === t ? 'bg-white text-[#111111] shadow-sm' : 'text-[#6b6b6b] hover:text-[#111111]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Ordenar por: Select de HyperUI. Ocupa el ancho completo en mobile. */}
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <label htmlFor="orden-catalogo" className="shrink-0 text-sm text-[#6b6b6b]">Ordenar por</label>
              <select
                id="orden-catalogo"
                value={orden}
                onChange={e => setOrden(e.target.value as Orden)}
                className="w-full rounded-lg border border-[#d4d4d4] bg-white px-3 py-2 text-sm text-[#111111] focus:border-[#111111] focus:outline-none sm:w-auto"
              >
                <option value="proximos">Más próximos</option>
                <option value="precio-asc">Precio: menor a mayor</option>
                <option value="precio-desc">Precio: mayor a menor</option>
                <option value="nombre">Nombre (A-Z)</option>
              </select>
            </div>
          </div>
        )}

        {loading && <div className="course-grid" role="status" aria-label="Cargando cursos">{Array.from({ length: 4 }).map((_, i) => <CourseCardSkeleton key={i} />)}</div>}
        {error && <div role="alert"><p>{error}</p><button className="button button-dark" onClick={retry}>Reintentar</button></div>}
        {!loading && !error && !catalogItems.length && <p>No hay cursos ni catas disponibles por el momento.</p>}
        {!loading && !error && catalogItems.length > 0 && !visibles.length && <p>No hay resultados para este filtro.</p>}
        {!loading && !error && visibles.length > 0 && (
          <div className="course-grid">{visibles.map(item => <CourseCard key={item.id} item={item} onSelect={course => navigate(`/cursos/${course.id}`)} />)}</div>
        )}

        <p className="demo-note">Cursos y eventos, Café Cabra</p>
      </section>
    </main>
  );
}