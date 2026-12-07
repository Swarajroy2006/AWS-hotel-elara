import { useEffect, useRef } from 'react';
import { CaretLeftIcon, CaretRightIcon, XIcon } from '@phosphor-icons/react';
import AssetImage from './AssetImage.jsx';
import { useDialog } from '../../hooks/useDialog.js';

/**
 * Accessible high-resolution image lightbox modal with keyboard navigation,
 * focus trapping, and focus restoration.
 */
export function LightboxModal({ images, activeIndex, onClose, onSelectIndex }) {
  const isOpen = Boolean(activeIndex !== null && activeIndex >= 0 && images[activeIndex]);
  const closeButtonRef = useRef(null);
  const dialogRef = useDialog({
    open: isOpen,
    onClose,
    initialFocusRef: closeButtonRef,
  });

  useEffect(() => {
    if (!isOpen || images.length <= 1) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onSelectIndex((activeIndex + 1) % images.length);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onSelectIndex((activeIndex - 1 + images.length) % images.length);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, activeIndex, images.length, onSelectIndex]);

  if (!isOpen) return null;

  const current = images[activeIndex];
  const src = typeof current === 'string' ? current : current.image;
  const caption = typeof current === 'string' ? `Gallery image ${activeIndex + 1}` : current.title;
  const subcaption = typeof current === 'string' ? '' : current.category;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-caption"
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto overscroll-contain bg-elara-dark/95 p-4 sm:p-8 focus:outline-none"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        ref={closeButtonRef}
        type="button"
        onClick={onClose}
        aria-label="Close image viewer"
        className="absolute right-4 top-4 sm:right-8 sm:top-8 flex h-11 w-11 items-center justify-center rounded-sm border border-elara-ivory/25 text-elara-ivory transition-colors hover:bg-elara-ivory/10"
      >
        <XIcon className="h-5 w-5" aria-hidden="true" />
      </button>

      <div className="relative flex max-h-[90vh] w-full max-w-5xl flex-col items-center">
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
            <p id="lightbox-caption" className="font-display text-lg text-elara-ivory">{caption}</p>
          </div>

          {images.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectIndex((activeIndex - 1 + images.length) % images.length)}
                aria-label="Previous image"
                className="flex h-11 w-11 items-center justify-center rounded-sm border border-elara-ivory/25 text-elara-ivory transition-colors hover:bg-elara-ivory/10"
              >
                <CaretLeftIcon className="h-4 w-4" aria-hidden="true" />
              </button>
              <span
                aria-live="polite"
                className="min-w-[3.5rem] text-center font-ui text-xs text-elara-ivory/75"
              >
                {activeIndex + 1} / {images.length}
              </span>
              <button
                type="button"
                onClick={() => onSelectIndex((activeIndex + 1) % images.length)}
                aria-label="Next image"
                className="flex h-11 w-11 items-center justify-center rounded-sm border border-elara-ivory/25 text-elara-ivory transition-colors hover:bg-elara-ivory/10"
              >
                <CaretRightIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default LightboxModal;

