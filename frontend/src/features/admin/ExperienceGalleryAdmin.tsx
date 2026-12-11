import { useEffect, useRef, useState } from 'react';
import { ImageLibrary } from './ImageLibrary';

interface GalleryImage { id: string; nombre: string; url: string }
const button = 'min-h-11 rounded-md border border-[#d4d4d4] px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50';

export function ExperienceGalleryAdmin() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [draft, setDraft] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [version, setVersion] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    fetch('/api/admin/imagenes/galeria', { signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? 'No pudimos cargar la galería.');
        return body as { items: GalleryImage[] };
      })
      .then(body => { if (!controller.signal.aborted) { setImages(body.items); setDirty(false); } })
      .catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'No pudimos cargar la galería.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [version]);

  function change(next: GalleryImage[]) { setImages(next); setDirty(true); setNotice(''); }
  function move(index: number, direction: number) {
    const next = [...images];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    change(next);
  }
  async function save() {
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/admin/imagenes/galeria', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imagenIds: images.map(image => image.id) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'No pudimos guardar la galería.');
      setDirty(false); setNotice('Galería guardada. Los cambios ya están disponibles en el inicio.');
    } catch (e) { setError(e instanceof Error ? e.message : 'No pudimos guardar la galería.'); }
    finally { setSaving(false); }
  }

  return <section className="space-y-5" aria-labelledby="gallery-admin-title">
    <div><h2 id="gallery-admin-title" className="text-base font-semibold">Galería de experiencias</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#6b6b6b]">Elige fotografías de cursos y experiencias anteriores para las dos filas del inicio. Son independientes de las imágenes de los cursos. Puedes publicar hasta 24 fotos.</p>
      <p className="mt-1 text-sm leading-relaxed text-[#6b6b6b]">Sube las nuevas fotografías en Biblioteca de imágenes y selecciónalas aquí. Las dos filas se forman automáticamente siguiendo el orden elegido.</p></div>
    {loading && <p role="status">Cargando galería…</p>}
    {error && <div role="alert" className="text-sm text-[#b3261e]">{error} <button type="button" className="underline" disabled={saving} onClick={() => { if (!dirty || window.confirm('Se descartarán los cambios sin guardar. ¿Recargar la galería?')) setVersion(v => v + 1); }}>Recargar galería</button></div>}
    {notice && <p role="status" className="text-sm text-[#1a7f37]">{notice}</p>}
    {!loading && <>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={button} disabled={saving} onClick={() => { setDraft(images); dialog.current?.showModal(); }}>Seleccionar desde la biblioteca</button>
        <span className="text-sm text-[#6b6b6b]">{images.length} de 24 fotos</span>
      </div>
      {!images.length && <p className="rounded-md bg-[#f5f5f5] p-5 text-sm">No hay fotografías seleccionadas. La sección del inicio permanece oculta hasta que selecciones y guardes al menos una.</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((image, index) => <article key={image.id} className="min-w-0 overflow-hidden rounded-lg border border-[#e5e5e5]">
          <img src={image.url} alt={image.nombre} className="h-40 w-full object-cover" />
          <div className="space-y-3 p-3"><p className="break-words text-sm font-medium">{index + 1}. {image.nombre}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={button} aria-label={`Mover antes ${image.nombre}`} disabled={saving || index === 0} onClick={() => move(index, -1)}>← Antes</button>
              <button type="button" className={button} aria-label={`Mover después ${image.nombre}`} disabled={saving || index === images.length - 1} onClick={() => move(index, 1)}>Después →</button>
              <button type="button" className={button} aria-label={`Quitar ${image.nombre} de la galería`} disabled={saving} onClick={() => change(images.filter(row => row.id !== image.id))}>Quitar</button>
            </div>
          </div>
        </article>)}
      </div>
      <p className="text-xs leading-relaxed text-[#6b6b6b]">Quitar una fotografía de esta selección no elimina el archivo de la biblioteca. Los cambios se publican al guardar.</p>
      <div className="flex flex-wrap items-center gap-3"><button type="button" className={button + ' bg-black text-white'} disabled={saving || !dirty} onClick={() => void save()}>{saving ? 'Guardando…' : 'Guardar galería'}</button>{dirty && <span className="text-sm text-[#6b6b6b]">Hay cambios sin guardar.</span>}</div>
    </>}
    <dialog ref={dialog} aria-labelledby="gallery-selector-title" className="m-auto max-h-[85dvh] w-[min(960px,94vw)] overflow-y-auto rounded-lg p-4 backdrop:bg-black/50 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 id="gallery-selector-title" className="text-lg font-semibold">Fotografías para la galería</h3><p className="text-sm text-[#6b6b6b]">{draft.length} de 24 seleccionadas.</p></div><button type="button" className={button} onClick={() => dialog.current?.close()}>Cancelar</button></div>
      <ImageLibrary maxSelection={24} selection={draft.map(image => image.id)} onToggle={image => setDraft(previous => previous.some(row => row.id === image.id) ? previous.filter(row => row.id !== image.id) : previous.length < 24 ? [...previous, image] : previous)} />
      <div className="sticky bottom-0 mt-4 flex justify-end border-t border-[#e5e5e5] bg-white pt-3"><button type="button" className={button + ' bg-black text-white'} onClick={() => { change(draft); dialog.current?.close(); }}>Usar selección ({draft.length})</button></div>
    </dialog>
  </section>;
}
