import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CatalogItem } from '../features/catalog/catalog-data';
import { firstAvailableCatalogDate, isCatalogItemAvailable } from '../features/catalog/catalog-data';
import { HeroVideo } from '../components/HeroVideo';
import { PastExperiencesGallery } from '../components/PastExperiencesGallery';
import { CourseCard } from '../features/catalog/CourseCard';
import { CourseCardSkeleton } from '../components/Skeleton';
import { FaArrowRightLong } from 'react-icons/fa6';

type Orden = 'proximos' | 'precio-asc' | 'precio-desc' | 'nombre';

export function CatalogPage({ items: catalogItems, loading, error, retry }: { items: CatalogItem[]; loading: boolean; error: string; retry: () => void }) {
  const navigate = useNavigate();
  const [tipo, setTipo] = useState('Todos');
  const [orden, setOrden] = useState<Orden>('proximos');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  const disponibles = useMemo(() => catalogItems.filter(item => isCatalogItemAvailable(item, now)), [catalogItems, now]);
  const tipos = useMemo(() => ['Todos', ...Array.from(new Set(disponibles.map(i => i.type)))], [disponibles]);
  const tipoSeleccionado = tipos.includes(tipo) ? tipo : 'Todos';

  const visibles = useMemo(() => {
    const filtrados = tipoSeleccionado === 'Todos' ? disponibles : disponibles.filter(i => i.type === tipoSeleccionado);
    const copia = [...filtrados];
    switch (orden) {
      case 'precio-asc': return copia.sort((a, b) => a.price - b.price);
      case 'precio-desc': return copia.sort((a, b) => b.price - a.price);
      case 'nombre': return copia.sort((a, b) => a.title.localeCompare(b.title, 'es'));
      default: return copia.sort((a, b) => firstAvailableCatalogDate(a, now).localeCompare(firstAvailableCatalogDate(b, now)));
    }
  }, [disponibles, tipoSeleccionado, orden, now]);

  return (
    <main id="contenido">
      <section id="inicio" aria-labelledby="hero-title" className="relative overflow-hidden border-b-[12px] border-[#e6bb08] bg-black">
        <HeroVideo />
        <div className="relative z-10 mx-auto flex min-h-[clamp(300px,50vh,460px)] max-w-5xl flex-col items-center justify-center gap-5 bg-gradient-to-b from-black/20 to-black/60 px-4 py-14 text-center">
          <span className="inline-flex items-center rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white backdrop-blur-sm">Café Cabra Escuela</span>
          <h1 id="hero-title" className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight text-white drop-shadow-lg sm:text-5xl lg:text-6xl">Aprende el arte del café.</h1>
          <p className="max-w-xl text-base leading-relaxed text-white/90 drop-shadow sm:text-lg">Descubre nuestros cursos y experiencias de café de especialidad. Aprende, practica y comparte tu pasión por el café.</p>
          <a href="#cursos" className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#e6bb08] px-5 py-2.5 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#d4ab00]">Ver cursos y eventos <FaArrowRightLong aria-hidden="true" /></a>
        </div>
      </section>
      <section className="catalog container" id="cursos" aria-labelledby="catalog-title">
        <div className="section-heading"><h2 id="catalog-title">Cursos y eventos</h2></div>
        <p className="section-description">Descubre nuestras experiencias y aprende nuevas técnicas junto a expertos del café.</p>

        {!loading && !error && disponibles.length > 0 && (
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              <div className="inline-flex gap-1 rounded-lg border border-[#e5e5e5] bg-[#f5f5f4] p-1">
                {tipos.map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTipo(t)}
                    className={`shrink-0 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
                      tipoSeleccionado === t ? 'bg-white text-[#111111] shadow-sm' : 'text-[#6b6b6b] hover:text-[#111111]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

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
        {!loading && !error && !disponibles.length && <div role="status" className="rounded-lg border border-[#e5e5e5] bg-[#fafafa] px-5 py-8 text-center sm:px-8">
          <h3 className="text-xl font-semibold text-[#111111]">Próximamente, nuevos cursos y catas</h3>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#6b6b6b]">Por el momento no hay actividades con inscripciones disponibles. Te invitamos a visitar nuevamente nuestro sitio para conocer las próximas fechas.</p>
        </div>}
        {!loading && !error && disponibles.length > 0 && !visibles.length && <p>No hay resultados para este filtro.</p>}
        {!loading && !error && visibles.length > 0 && (
          <div className="course-grid">{visibles.map(item => <CourseCard key={item.id} item={item} onSelect={course => navigate(`/cursos/${course.id}`)} />)}</div>
        )}

        <p className="demo-note">Cursos y eventos, Café Cabra</p>
      </section>
      <PastExperiencesGallery />
    </main>
  );
}
