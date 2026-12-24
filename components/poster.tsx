import { tr } from '@/lib/locale';
import { Download, Image as Picture, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { filmFor } from '@/lib/films';
import { showInfo } from '../src/boxoffice';

export function Poster({ screening, seat }: { screening: string; seat: string }) {
  const modal = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const film = filmFor(screening);
  useEffect(() => {
    if (!open) return;
    let active = true;
    let link = '';
    const show = showInfo(screening);
    import('@/lib/poster')
      .then(({ renderPoster }) => renderPoster(film, seat, show?.date, show?.time))
      .then((blob) => {
        if (!active) return;
        link = URL.createObjectURL(blob);
        setUrl(link);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (link) URL.revokeObjectURL(link);
    };
  }, [open, film, screening, seat]);

  return (
    <>
      <button
        className="poster-link"
        aria-label={tr('Souvenir poster for ') + seat}
        onClick={() => {
          setOpen(true);
          modal.current?.showModal();
        }}
      >
        <Picture size={15} /> {tr('Souvenir poster')}
      </button>
      <dialog
        ref={modal}
        className="poster-view"
        data-movie={film.id}
        aria-label={film.title + ' souvenir poster'}
        onClick={(e) => {
          if (e.target === e.currentTarget) modal.current?.close();
        }}
        onClose={() => {
          setOpen(false);
          setUrl('');
          setFailed(false);
        }}
      >
        <div>
          {url ? (
            <>
              <img src={url} alt={film.title + ' collector poster, seat ' + seat} />
              <a href={url} download={'LastSeat-' + film.id + '-' + seat + '.png'}>
                <Download size={17} /> {tr('Save poster')}
              </a>
              <p>{tr('1080 × 1620 PNG · No QR or ticket code')}</p>
            </>
          ) : (
            <p role="status">
              {failed
                ? 'Could not load the artwork. Close and try again.'
                : tr('Printing your poster…')}
            </p>
          )}
          <button className="close-poster" onClick={() => modal.current?.close()}>
            <X size={14} /> {tr('Close poster')}
          </button>
        </div>
      </dialog>
    </>
  );
}
