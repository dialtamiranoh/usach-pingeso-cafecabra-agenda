import { useEffect, useState } from 'react';

export function PastExperiencesGallery() {
  const [images, setImages] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/galeria', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Galería no disponible');
        return response.json() as Promise<{ images: string[] }>;
      })
      .then(body => {
        if (!controller.signal.aborted && Array.isArray(body.images)) {
          setImages([...new Set(body.images.filter(url => typeof url === 'string' && url.length > 0))]);
        }
      })
      .catch(() => { /* Una galería vacía no interrumpe el catálogo ni las reservas. */ });
    return () => controller.abort();
  }, []);

  if (!images.length) return null;
  // Repite el conjunto para llenar pantallas grandes sin huecos al reiniciar.
  const sequence = Array.from({ length: Math.max(1, Math.ceil(6 / images.length)) }, () => images).flat();
  const rows = [sequence, [...sequence.slice(Math.ceil(images.length / 2)), ...sequence.slice(0, Math.ceil(images.length / 2))]];

  return <section className="past-experiences" aria-labelledby="past-experiences-title">
    <div className="container past-experiences-heading">
      <p className="eyebrow">MOMENTOS COMPARTIDOS</p>
      <h2 id="past-experiences-title">Así se vive Café Cabra</h2>
      <p>Un vistazo a nuestras experiencias anteriores.</p>
    </div>
    <div className="memories-gallery" tabIndex={0} role="group" aria-label="Fotografías de experiencias anteriores. El movimiento se detiene al pasar el cursor o enfocar la galería.">
      {rows.map((row, rowIndex) => <div className={`memories-row ${rowIndex ? 'memories-row-reverse' : ''}`} key={rowIndex}>
        <div className="memories-track">
          {[0, 1].map(copy => <div className="memories-set" key={copy} aria-hidden={copy === 1 ? true : undefined}>
            {row.map((url, index) => <img key={`${index}-${url}`} src={url}
              alt={copy === 0 && index < images.length ? 'Momentos de cursos y experiencias de Café Cabra' : ''}
              loading="lazy" decoding="async" width="360" height="240" draggable={false} />)}
          </div>)}
        </div>
      </div>)}
    </div>
  </section>;
}
