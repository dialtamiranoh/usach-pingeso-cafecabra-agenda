import { useEffect, useRef, useState } from 'react';
import { FaCloudArrowUp, FaTrashCan, FaCheck } from 'react-icons/fa6';
import { deleteImage, listImages, optimizeImage, uploadImage, type ImageList, type LibraryImage } from './image-library';
import { Alert } from '../../components/Alert';
import { ConfirmModal } from '../../components/ConfirmModal';
import { MessageModal } from '../../components/MessageModal';
import { btnForm } from '../../components/buttonStyles';

export function ImageLibrary({ selection, onToggle, maxSelection = 3 }: { selection?: string[]; onToggle?: (image: LibraryImage) => void; maxSelection?: number }) {
  const choosing = selection !== undefined;
  const [data, setData] = useState<ImageList>({ items: [], total: 0, page: 1, pageSize: 24 });
  const [page, setPage] = useState(1), [query, setQuery] = useState(''), [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false), [dragging, setDragging] = useState(false), [progress, setProgress] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null), [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [failures, setFailures] = useState<string[]>([]);
  // Resultado del borrado (OK/error) en MessageModal; la subida masiva sigue inline por su lista de fallos.
  const [aviso, setAviso] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);
  const input = useRef<HTMLInputElement>(null), uploading = useRef(false), dragDepth = useRef(0);
  useEffect(() => {
    const abort = new AbortController(); setLoading(true); setError('');
    const timer = window.setTimeout(() => {
      listImages(page, query, abort.signal).then(setData).catch(e => { if (!abort.signal.aborted) setError(e.message); })
        .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    }, 200);
    return () => { window.clearTimeout(timer); abort.abort(); };
  }, [page, query, version]);
  async function upload(files: File[]) {
    if (uploading.current || choosing || !files.length) return;
    if (files.length > 10) { setError('Sube hasta 10 imágenes a la vez.'); return; }
    uploading.current = true; setBusy(true); setError(''); setNotice(''); setFailures([]);
    const problems: string[] = []; let saved = 0;
    try {
      for (const [index, file] of files.entries()) {
        try {
          setProgress('Preparando ' + file.name + ' (' + (index + 1) + '/' + files.length + ')');
          const optimized = await optimizeImage(file);
          await uploadImage(optimized, value => setProgress('Subiendo ' + file.name + ': ' + value + '%'));
          saved++;
        } catch (e) { problems.push(file.name + ': ' + (e instanceof Error ? e.message : 'No se pudo subir.')); }
      }
      setFailures(problems); if (saved) setNotice(saved + (saved === 1 ? ' imagen guardada.' : ' imágenes guardadas.'));
      setPage(1); setVersion(v => v + 1);
    } finally { setBusy(false); uploading.current = false; setProgress(''); if (input.current) input.current.value = ''; }
  }
  async function remove(image: LibraryImage) {
    setDeleting(image.id); setAviso(null);
    try { await deleteImage(image.id); setConfirmDelete(null); setAviso({ tipo: 'success', texto: 'Imagen eliminada.' }); setPage(1); setVersion(v => v + 1); }
    catch (e) { setConfirmDelete(null); setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No se pudo eliminar.' }); setVersion(v => v + 1); }
    finally { setDeleting(null); }
  }
  return <section className="space-y-4" aria-label="Biblioteca de imágenes">
    {!choosing && <>
      <p className="text-sm text-[#6b6b6b]">Sube JPG, PNG o WebP de hasta 5 MB. Las imágenes se convierten a WebP, con un máximo de 1600 píxeles y 500 KB. Puedes cargar hasta 10 a la vez.</p>
      <div onDragEnter={e => { e.preventDefault(); dragDepth.current++; setDragging(true); }}
        onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = busy ? 'none' : 'copy'; }}
        onDragLeave={e => { e.preventDefault(); if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }}
        onDrop={e => { e.preventDefault(); dragDepth.current = 0; setDragging(false); void upload(Array.from(e.dataTransfer.files)); }}
        className={'rounded-lg border-2 border-dashed p-8 text-center ' + (dragging ? 'border-[#e6bb08] bg-[#fffbea]' : 'border-[#d4d4d4] bg-[#fafafa]')}>
        <FaCloudArrowUp className="mx-auto mb-3 text-3xl" aria-hidden="true" />
        <p className="mb-3 text-sm">Arrastra tus imágenes aquí o selecciónalas desde tu equipo.</p>
        <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
          onChange={e => void upload(Array.from(e.target.files ?? []))} disabled={busy} aria-label="Archivos de imagen" />
        <button type="button" className={btnForm + ' bg-black text-white'} disabled={busy} onClick={() => input.current?.click()}>Subir imágenes</button>
        {busy && <p role="status" className="mt-3 text-sm" aria-live="polite">{progress}</p>}
      </div>
    </>}
    <label className="block text-sm">Buscar por nombre
      <input type="search" value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} className="mt-1 block w-full rounded-md border border-[#d4d4d4] px-3 py-2" />
    </label>
    {notice && <Alert variant="success">{notice}</Alert>}
    {error && <Alert variant="error">{error} <button type="button" className="underline" onClick={() => setVersion(v => v + 1)}>Actualizar biblioteca</button></Alert>}
    {!!failures.length && <Alert variant="error"><ul className="space-y-1">{failures.map((message, i) => <li key={i}>{message}</li>)}</ul></Alert>}
    {loading ? <p role="status" className="text-sm text-[#6b6b6b]">Cargando imágenes...</p> : <>
      {!data.items.length && <p className="rounded-md bg-[#f5f5f5] p-5 text-sm">No hay imágenes{query ? ' con ese nombre.' : '. Súbelas desde Mantenedores, en Biblioteca de imágenes.'}</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.items.map(image => {
          const selected = selection?.includes(image.id), unavailable = image.estado !== 'ACTIVA';
          return <article key={image.id} className={'overflow-hidden rounded-lg border bg-white ' + (selected ? 'border-[#e6bb08] ring-2 ring-[#e6bb08]' : 'border-[#e5e5e5]')}>
            {choosing ? <button type="button" aria-pressed={Boolean(selected)} aria-label={(selected ? 'Quitar ' : 'Seleccionar ') + image.nombre}
              className="block w-full" disabled={unavailable || (!selected && selection.length >= maxSelection)} onClick={() => onToggle?.(image)}>
              <img src={image.url} alt={image.nombre} loading="lazy" className="h-36 w-full object-cover" />
            </button> : !unavailable ? <img src={image.url} alt={image.nombre} loading="lazy" className="h-40 w-full object-cover" /> : <div className="flex h-40 items-center justify-center bg-[#f5f5f5] text-sm">Eliminación pendiente</div>}
            <div className="space-y-2 p-3">
              <p className="break-all text-sm font-medium">{image.nombre}</p>
              <p className="text-xs text-[#6b6b6b]">{Math.ceil(image.peso / 1024)} KB · {image.ancho} × {image.alto} px</p>
              {choosing ? <button type="button" className={btnForm + ' w-full'} disabled={unavailable || (!selected && selection.length >= maxSelection)} onClick={() => onToggle?.(image)}>
                {selected && <FaCheck aria-hidden="true" />}{selected ? 'Seleccionada ' + (selection.indexOf(image.id) + 1) : 'Seleccionar'}
              </button> : <>
                <p className="text-xs text-[#6b6b6b]">{image.usos.length ? `En uso en ${image.usos.length} ${image.usos.length === 1 ? 'actividad' : 'actividades'}` : image.enGaleria ? 'En uso' : 'Sin uso'}{image.enGaleria && ' · Galería del inicio'}</p>
                <button type="button" className={btnForm} disabled={!!image.usos.length || image.enGaleria || deleting !== null || busy}
                  title={image.usos.length || image.enGaleria ? 'Quita la imagen de sus eventos y de la galería antes de eliminarla.' : undefined} onClick={() => setConfirmDelete(image.id)}>
                  <FaTrashCan aria-hidden="true" />{unavailable ? 'Reintentar eliminación' : 'Eliminar'}
                </button>
              </>}
            </div>
          </article>;
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" className={btnForm} disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Anterior</button>
        <span className="order-first w-full text-center sm:order-none sm:w-auto">Página {page} de {Math.max(1, Math.ceil(data.total / data.pageSize))} · {data.total} imágenes</span>
        <button type="button" className={btnForm} disabled={page * data.pageSize >= data.total} onClick={() => setPage(p => p + 1)}>Siguiente</button>
      </div>
    </>}
    <ConfirmModal
      open={confirmDelete !== null}
      title="Eliminar imagen"
      message="¿Eliminar esta imagen definitivamente? No se puede deshacer."
      confirmVariant="eliminar"
      confirmLabel="Sí, eliminar"
      danger
      busy={deleting !== null}
      onConfirm={() => { const img = data.items.find(i => i.id === confirmDelete); if (img) void remove(img); }}
      onCancel={() => setConfirmDelete(null)}
    />
    <MessageModal open={!!aviso} variant={aviso?.tipo ?? 'success'} message={aviso?.texto ?? ''} onClose={() => setAviso(null)} />
  </section>;
}
