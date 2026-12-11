import { useEffect, useState } from 'react';
import type { GalleryItem } from '@/lib/supabase';

export function Gallery({ items }: { items: GalleryItem[] }) {
  const [lightbox, setLightbox] = useState<GalleryItem | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onBack = (e: Event) => {
      e.preventDefault();
      setLightbox(null);
    };
    window.addEventListener('bkm:android-back', onBack);
    return () => window.removeEventListener('bkm:android-back', onBack);
  }, [lightbox]);

  if (!items.length) {
    return (
      <div className="ggrid">
        <div className="empty">Photos from the temple will appear here soon.</div>
      </div>
    );
  }

  return (
    <>
      <div className="ggrid">
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            aria-label={`Open photo ${it.title || ''}`}
            onClick={() => setLightbox(it)}
          >
            <img src={it.data} alt={it.title || 'Temple photo'} loading="lazy" />
            {it.title && <span>{it.title}</span>}
          </button>
        ))}
      </div>
      {lightbox && (
        <div className="lightbox" onClick={(e) => {
          if (e.target === e.currentTarget) setLightbox(null);
        }}>
          <button type="button" aria-label="Close photo" onClick={() => setLightbox(null)}>
            ×
          </button>
          <img src={lightbox.data} alt={lightbox.title || ''} />
          <p>{lightbox.title || ''}</p>
        </div>
      )}
    </>
  );
}
