import { useEffect, useState } from 'react';
import { ImageLibrary } from './ImageLibrary';
import { Alert } from '../../components/Alert';
import { ConfirmModal } from '../../components/ConfirmModal';
import { MessageModal } from '../../components/MessageModal';
import { btnForm } from '../../components/buttonStyles';
import { Modal } from '../../components/Modal';
import { FaArrowLeft, FaArrowRight } from 'react-icons/fa6';

interface GalleryImage { id: string; nombre: string; url: string }

export function ExperienceGalleryAdmin() {
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [draft, setDraft] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(false);
  // Resultado de guardar (OK/error) en MessageModal; `error` queda para el fallo de carga (con recargar).
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);
  const [confirmarRecarga, setConfirmarRecarga] = useState(false);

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

  function change(next: GalleryImage[]) { setImages(next); setDirty(true); setAviso(null); }
  function move(index: number, direction: number) {
    const next = [...images];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    change(next);
  }
  async function save() {
    setSaving(true); setError(''); setAviso(null);
    try {
      const response = await fetch('/api/admin/imagenes/galeria', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imagenIds: images.map(image => image.id) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? 'No pudimos guardar la galería.');
      setDirty(false); setAviso({ tipo: 'success', texto: 'Galería guardada. Los cambios ya están disponibles en el inicio.' });
    } catch (e) { setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No pudimos guardar la galería.' }); }
    finally { setSaving(false); }
  }

  return <section className="space-y-5" aria-label="Galería de experiencias">
    <div>
      <p className="text-sm leading-relaxed text-[#6b6b6b]">Elige fotografías de cursos y experiencias anteriores para las dos filas del inicio. Son independientes de las imágenes de los cursos. Puedes publicar hasta 24 fotos.</p>
      <p className="mt-1 text-sm leading-relaxed text-[#6b6b6b]">Sube las nuevas fotografías en Biblioteca de imágenes y selecciónalas aquí. Las dos filas se forman automáticamente siguiendo el orden elegido.</p></div>
    {loading && <p role="status">Cargando galería…</p>}
    {error && <Alert variant="error">{error} <button type="button" className="underline" disabled={saving} onClick={() => { if (dirty) setConfirmarRecarga(true); else setVersion(v => v + 1); }}>Recargar galería</button></Alert>}
    {!loading && <>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btnForm} disabled={saving} onClick={() => { setDraft(images); setOpen(true); }}>Seleccionar desde la biblioteca</button>
        <span className="text-sm text-[#6b6b6b]">{images.length} de 24 fotos</span>
      </div>
      {!images.length && <p className="rounded-md bg-[#f5f5f5] p-5 text-sm">No hay fotografías seleccionadas. La sección del inicio permanece oculta hasta que selecciones y guardes al menos una.</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((image, index) => <article key={image.id} className="min-w-0 overflow-hidden rounded-lg border border-[#e5e5e5]">
          <img src={image.url} alt={image.nombre} className="h-40 w-full object-cover" />
          <div className="space-y-3 p-3"><p className="break-words text-sm font-medium">{index + 1}. {image.nombre}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={btnForm} aria-label={`Mover antes ${image.nombre}`} disabled={saving || index === 0} onClick={() => move(index, -1)}><FaArrowLeft aria-hidden="true" /> Antes</button>
              <button type="button" className={btnForm} aria-label={`Mover después ${image.nombre}`} disabled={saving || index === images.length - 1} onClick={() => move(index, 1)}>Después <FaArrowRight aria-hidden="true" /></button>
              <button type="button" className={btnForm} aria-label={`Quitar ${image.nombre} de la galería`} disabled={saving} onClick={() => change(images.filter(row => row.id !== image.id))}>Quitar</button>
            </div>
          </div>
        </article>)}
      </div>
      <p className="text-xs leading-relaxed text-[#6b6b6b]">Quitar una fotografía de esta selección no elimina el archivo de la biblioteca. Los cambios se publican al guardar.</p>
      <div className="flex flex-wrap items-center gap-3"><button type="button" className={btnForm + ' bg-black text-white'} disabled={saving || !dirty} onClick={() => void save()}>{saving ? 'Guardando…' : 'Guardar galería'}</button>{dirty && <span className="text-sm text-[#6b6b6b]">Hay cambios sin guardar.</span>}</div>
    </>}
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      titleId="gallery-selector-title"
      title="Fotografías para la galería"
      subtitle={`${draft.length} de 24 seleccionadas.`}
      maxWidth="max-w-[960px]"
      footer={<button type="button" className={btnForm + ' bg-black text-white'} onClick={() => { change(draft); setOpen(false); }}>Usar selección ({draft.length})</button>}
    >
      <ImageLibrary maxSelection={24} selection={draft.map(image => image.id)} onToggle={image => setDraft(previous => previous.some(row => row.id === image.id) ? previous.filter(row => row.id !== image.id) : previous.length < 24 ? [...previous, image] : previous)} />
    </Modal>
    <ConfirmModal
      open={confirmarRecarga}
      title="Descartar cambios"
      message="Se descartarán los cambios sin guardar y se recargará la galería. ¿Continuar?"
      confirmVariant="desactivar"
      confirmLabel="Sí, recargar"
      danger
      onConfirm={() => { setConfirmarRecarga(false); setVersion(v => v + 1); }}
      onCancel={() => setConfirmarRecarga(false)}
    />
    <MessageModal open={!!aviso} variant={aviso?.tipo ?? 'success'} message={aviso?.texto ?? ''} onClose={() => setAviso(null)} />
  </section>;
}
