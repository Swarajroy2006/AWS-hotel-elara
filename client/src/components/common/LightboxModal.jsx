import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import AssetImage from './AssetImage.jsx';

/**
 * Accessible high-resolution image lightbox modal with keyboard navigation.
 */
export function LightboxModal({ images, activeIndex, onClose, onSelectIndex }) {
  const isOpen = activeIndex !== null && activeIndex >= 0 && images[activeIndex];

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowRight') {
        onSelectIndex((activeIndex + 1) % images.length);
      } else if (event.key === 'ArrowLeft') {
        onSelectIndex((activeIndex - 1 + images.length) % images.length);
      }
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, activeIndex, images.length, onClose, onSelectIndex]);

  if (!isOpen) return null;

  const current = images[activeIndex];
  const src = typeof current === 'string' ? current : current.image;
  const caption = typeof current === 'string' ? `Gallery image ${activeIndex + 1}` : current.title;
  const subcaption = typeof current === 'string' ? '' : current.category;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={caption}
      className="fixed inset-0 z-50 flex items-center justify-center bg-elara-dark/95 p-4 sm:p-8"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close image viewer"
        className="absolute right-4 top-4 sm:right-8 sm:top-8 flex h-11 w-11 items-center justify-center rounded-sm border border-elara-ivory/25 text-elara-ivory transition hover:bg-elara-ivory/10"
      >
        <X className="h-5 w-5" />
      </button>

      <div
        className="relative flex max-h-[90vh] w-full max-w-5xl flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative w-full overflow-hidden rounded-sm bg-elara-forest/30">
          <AssetImage
            src={src}
            alt={caption}
            className="max-h-[75vh] w-full object-contain"
          />
        </div>

        <div className="mt-4 flex w-full items-center justify-between gap-4 text-elara-ivory">
          <div>
            {subcaption && (
              <p className="font-ui text-xs uppercase tracking-[0.18em] text-elara-gold">
                {subcaption}
              </p>
            )}
            <p className="font-display text-lg text-elara-ivory">{caption}</p>
          </div>

          {images.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectIndex((activeIndex - 1 + images.length) % images.length)}
                aria-label="Previous image"
                className="flex h-10 w-10 items-center justify-center rounded-sm border border-elara-ivory/25 text-elara-ivory transition hover:bg-elara-ivory/10"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="min-w-[3.5rem] text-center font-ui text-xs text-elara-ivory/75">
                {activeIndex + 1} / {images.length}
              </span>
              <button
                type="button"
                onClick={() => onSelectIndex((activeIndex + 1) % images.length)}
                aria-label="Next image"
                className="flex h-10 w-10 items-center justify-center rounded-sm border border-elara-ivory/25 text-elara-ivory transition hover:bg-elara-ivory/10"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default LightboxModal;

