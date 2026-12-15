import { useState } from 'react';
import { ImageLibrary } from './ImageLibrary';
import type { LibraryImage } from './image-library';
import { btnForm } from '../../components/buttonStyles';
import { Modal } from '../../components/Modal';

export interface SelectedImage { id: string | null; url: string }
export function EventImages({ images, onChange, disabled }: { images: SelectedImage[]; onChange: (images: SelectedImage[]) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<SelectedImage[]>([]);
    const legacy = images.some(image => !image.id);
  function toggle(image: LibraryImage) {
    setDraft(prev => prev.some(row => row.id === image.id) ? prev.filter(row => row.id !== image.id) : prev.length < 3 ? [...prev, image] : prev);
  }
  return <section className="space-y-3 border-t border-[#e5e5e5] pt-4">
    <div><h4 className="text-sm font-semibold">Imágenes del evento</h4><p className="mt-1 text-sm text-[#6b6b6b]">Puedes seleccionar hasta 3 imágenes de la biblioteca. La primera seleccionada será la principal.</p></div>
    <div className="flex flex-wrap gap-3">
      {images.map((image, index) => <article key={image.id ?? image.url} className="w-40 overflow-hidden rounded-md border border-[#e5e5e5]">
        <img src={image.url} alt={'Imagen ' + (index + 1) + ' del evento'} className="h-28 w-full object-cover" />
        <div className="space-y-2 p-2"><p className="text-xs font-medium">{index === 0 ? 'Principal' : 'Secundaria ' + index}</p>
          {!legacy && <div className="flex flex-wrap gap-1">
            {index > 0 && <button type="button" className="text-xs underline" disabled={disabled} onClick={() => onChange([image, ...images.filter((_, i) => i !== index)])}>Hacer principal</button>}
            <button type="button" className="text-xs underline" disabled={disabled} onClick={() => onChange(images.filter((_, i) => i !== index))}>Quitar</button>
          </div>}
        </div>
      </article>)}
    </div>
    {legacy && <p className="text-xs text-[#6b6b6b]">Estas fotos son anteriores a la biblioteca y se conservarán al guardar. Si eliges imágenes de la biblioteca, reemplazarán las fotos actuales.</p>}
    <button type="button" className={btnForm} disabled={disabled} onClick={() => { setDraft(images.filter(image => image.id)); setOpen(true); }}>Seleccionar desde la biblioteca</button>
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      titleId="image-selector-title"
      title="Seleccionar imágenes"
      subtitle={`${draft.length} de 3 seleccionadas. Sube nuevas fotos desde Mantenedores, en Biblioteca de imágenes.`}
      maxWidth="max-w-[960px]"
      footer={<button type="button" className={btnForm + ' bg-black text-white'} onClick={() => { onChange(draft); setOpen(false); }}>Usar selección ({draft.length})</button>}
    >
      <ImageLibrary selection={draft.map(image => image.id!)} onToggle={toggle} />
    </Modal>
  </section>;
}
