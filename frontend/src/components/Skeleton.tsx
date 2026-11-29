// Primitivas de carga (shimmer) reutilizables en todo el sistema.

// Bloque base: width/height aceptan cualquier medida CSS; radius en px.
export function Skeleton({ className = '', width, height, radius = 6 }: {
  className?: string;
  width?: string;
  height?: string;
  radius?: number;
}) {
  return <span className={`skeleton ${className}`.trim()} style={{ width, height, borderRadius: radius, display: 'block' }} aria-hidden="true" />;
}

// Tarjeta de curso en carga, con la misma estructura visual que CourseCard.
export function CourseCardSkeleton() {
  return (
    <article className="course-card" aria-hidden="true">
      <div className="course-image"><Skeleton width="100%" height="265px" radius={0} /></div>
      <div className="course-body">
        <Skeleton className="skeleton-line" width="35%" height="12px" />
        <Skeleton className="skeleton-line" width="80%" height="22px" />
        <Skeleton className="skeleton-line" width="100%" height="47px" />
        <Skeleton width="100%" height="44px" radius={8} />
      </div>
    </article>
  );
}

// Filas de tabla en carga, para los listados del panel (Tailwind).
export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" aria-label="Cargando" className="space-y-3">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-3">
          {Array.from({ length: cols }).map((_, c) => <Skeleton key={c} className="flex-1" height="20px" />)}
        </div>
      ))}
    </div>
  );
}

// Tiles de métrica en carga, para el dashboard.
export function StatSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-label="Cargando" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => <Skeleton key={i} height="92px" radius={8} />)}
    </div>
  );
}