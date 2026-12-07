import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowsClockwiseIcon,
  CropIcon,
  FlipHorizontalIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  UploadSimpleIcon,
} from '@phosphor-icons/react';
import Button from '../common/Button.jsx';
import ModalDialog from '../common/ModalDialog.jsx';

export const CROP_VIEWPORT_SIZE = 280;
export const OUTPUT_IMAGE_SIZE = 600;

/**
 * Computes minimum scale and clamped image-local pan bounds so the rotated,
 * flipped image always covers the entire 1:1 square crop frame with zero gaps.
 */
export function computeCropGeometry({
  naturalWidth,
  naturalHeight,
  viewportSize = CROP_VIEWPORT_SIZE,
  zoom = 1,
  rotationDegrees = 0,
  pan = { x: 0, y: 0 },
}) {
  const safeW = Math.max(1, naturalWidth || viewportSize);
  const safeH = Math.max(1, naturalHeight || viewportSize);
  const rad = (rotationDegrees * Math.PI) / 180;
  const coverFactor = Math.abs(Math.cos(rad)) + Math.abs(Math.sin(rad));
  const minCoverScale = Math.max(viewportSize / safeW, viewportSize / safeH) * coverFactor;
  const effectiveScale = minCoverScale * Math.max(1, zoom);
  const drawWidth = safeW * effectiveScale;
  const drawHeight = safeH * effectiveScale;
  const requiredSpan = viewportSize * coverFactor;
  const maxPanX = Math.max(0, (drawWidth - requiredSpan) / 2);
  const maxPanY = Math.max(0, (drawHeight - requiredSpan) / 2);

  return {
    drawWidth,
    drawHeight,
    maxPanX,
    maxPanY,
    clampedPan: {
      x: Math.max(-maxPanX, Math.min(maxPanX, pan.x)),
      y: Math.max(-maxPanY, Math.min(maxPanY, pan.y)),
    },
  };
}

/**
 * Renders the cropped, rotated, flipped 1:1 square image into a 600x600 JPEG File.
 */
export async function exportSquareProfilePhoto({
  imageSrc,
  naturalWidth,
  naturalHeight,
  zoom,
  rotationDegrees,
  flipH,
  pan,
  viewportSize = CROP_VIEWPORT_SIZE,
  outputSize = OUTPUT_IMAGE_SIZE,
}) {
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load image for cropping.'));
    img.src = imageSrc;
  });

  const { drawWidth, drawHeight, clampedPan } = computeCropGeometry({
    naturalWidth: naturalWidth || image.naturalWidth,
    naturalHeight: naturalHeight || image.naturalHeight,
    viewportSize,
    zoom,
    rotationDegrees,
    pan,
  });

  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image cropping is unavailable in this browser.');
  }

  const ratio = outputSize / viewportSize;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outputSize, outputSize);
  ctx.save();
  ctx.translate(outputSize / 2, outputSize / 2);
  ctx.rotate((rotationDegrees * Math.PI) / 180);
  if (flipH) ctx.scale(-1, 1);
  ctx.translate(clampedPan.x * ratio, clampedPan.y * ratio);
  ctx.drawImage(
    image,
    -(drawWidth * ratio) / 2,
    -(drawHeight * ratio) / 2,
    drawWidth * ratio,
    drawHeight * ratio
  );
  ctx.restore();

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('Could not encode cropped photo.'))),
      'image/jpeg',
      0.92
    );
  });

  return new File([blob], 'profile-photo-1x1.jpg', { type: 'image/jpeg' });
}

export function ProfilePhotoEditorModal({
  open,
  imageSrc,
  naturalSize,
  busy = false,
  onClose,
  onChooseAnother,
  onSave,
}) {
  const [zoom, setZoom] = useState(1);
  const [baseRotation, setBaseRotation] = useState(0);
  const [straighten, setStraighten] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [exportError, setExportError] = useState('');
  const [rendering, setRendering] = useState(false);
  const dragRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setBaseRotation(0);
    setStraighten(0);
    setFlipH(false);
    setPan({ x: 0, y: 0 });
    setExportError('');
  }, [open, imageSrc]);

  const totalRotation = baseRotation + straighten;

  const geometry = useMemo(
    () =>
      computeCropGeometry({
        naturalWidth: naturalSize?.width,
        naturalHeight: naturalSize?.height,
        viewportSize: CROP_VIEWPORT_SIZE,
        zoom,
        rotationDegrees: totalRotation,
        pan,
      }),
    [naturalSize?.width, naturalSize?.height, zoom, totalRotation, pan]
  );

  const applyScreenDeltaToLocalPan = useCallback(
    (deltaScreenX, deltaScreenY) => {
      const rad = (-totalRotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      let localDeltaX = deltaScreenX * cos - deltaScreenY * sin;
      const localDeltaY = deltaScreenX * sin + deltaScreenY * cos;
      if (flipH) localDeltaX = -localDeltaX;

      setPan((prev) => {
        const next = { x: prev.x + localDeltaX, y: prev.y + localDeltaY };
        return computeCropGeometry({
          naturalWidth: naturalSize?.width,
          naturalHeight: naturalSize?.height,
          viewportSize: CROP_VIEWPORT_SIZE,
          zoom,
          rotationDegrees: totalRotation,
          pan: next,
        }).clampedPan;
      });
    },
    [totalRotation, flipH, naturalSize?.width, naturalSize?.height, zoom]
  );

  const handlePointerDown = (event) => {
    if (busy || rendering) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerMove = (event) => {
    if (!dragRef.current) return;
    const dx = event.clientX - dragRef.current.x;
    const dy = event.clientY - dragRef.current.y;
    dragRef.current = { x: event.clientX, y: event.clientY };
    applyScreenDeltaToLocalPan(dx, dy);
  };

  const handlePointerUp = (event) => {
    if (!dragRef.current) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    dragRef.current = null;
  };

  const handleCropKeyDown = (event) => {
    const step = event.shiftKey ? 20 : 8;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      applyScreenDeltaToLocalPan(-step, 0);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      applyScreenDeltaToLocalPan(step, 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      applyScreenDeltaToLocalPan(0, -step);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      applyScreenDeltaToLocalPan(0, step);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      setZoom((z) => Math.min(3, Number((z + 0.1).toFixed(2))));
    } else if (event.key === '-') {
      event.preventDefault();
      setZoom((z) => Math.max(1, Number((z - 0.1).toFixed(2))));
    } else if (event.key === '[') {
      event.preventDefault();
      setBaseRotation((r) => r - 90);
    } else if (event.key === ']') {
      event.preventDefault();
      setBaseRotation((r) => r + 90);
    }
  };

  const handleWheel = (event) => {
    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.08 : -0.08;
    setZoom((z) => Math.max(1, Math.min(3, Number((z + delta).toFixed(2)))));
  };

  const resetTransforms = () => {
    setZoom(1);
    setBaseRotation(0);
    setStraighten(0);
    setFlipH(false);
    setPan({ x: 0, y: 0 });
  };

  const handleSave = async () => {
    if (!imageSrc || busy || rendering) return;
    setExportError('');
    setRendering(true);
    try {
      const file = await exportSquareProfilePhoto({
        imageSrc,
        naturalWidth: naturalSize?.width,
        naturalHeight: naturalSize?.height,
        zoom,
        rotationDegrees: totalRotation,
        flipH,
        pan: geometry.clampedPan,
      });
      await onSave?.(file);
    } catch (error) {
      setExportError(error?.message || 'Could not process the selected photo.');
    } finally {
      setRendering(false);
    }
  };

  const working = busy || rendering;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      canClose={!working}
      labelledBy="photo-editor-title"
      className="max-w-lg rounded-2xl border elara-hairline p-6 shadow-2xl"
    >
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="elara-eyebrow">Profile Photo</p>
            <h2 id="photo-editor-title" className="mt-1 font-display text-2xl text-elara-dark">
              Crop &amp; adjust (1:1)
            </h2>
            <p className="mt-1 text-xs text-elara-muted">
              Drag to position, scroll or slide to zoom, and rotate as needed. Saved as a 1:1 square ({OUTPUT_IMAGE_SIZE}×{OUTPUT_IMAGE_SIZE}).
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-elara-ivory px-2.5 py-1 font-ui text-[11px] font-medium text-elara-forest">
            <CropIcon className="h-3.5 w-3.5" aria-hidden="true" />
            1:1
          </span>
        </div>

        {/* 1:1 Crop Stage */}
        <div className="flex justify-center rounded-xl bg-elara-dark p-4 sm:p-5">
          <div
            role="application"
            aria-label="1:1 photo crop area. Drag or use arrow keys to position, plus and minus to zoom, brackets to rotate."
            tabIndex={0}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleCropKeyDown}
            onWheel={handleWheel}
            style={{ width: CROP_VIEWPORT_SIZE, height: CROP_VIEWPORT_SIZE }}
            className="relative cursor-grab touch-none select-none overflow-hidden rounded-lg border border-white/25 bg-black/40 focus:outline-none focus:ring-2 focus:ring-elara-gold active:cursor-grabbing"
          >
            {imageSrc && (
              <img
                src={imageSrc}
                alt="Crop preview"
                draggable={false}
                style={{
                  width: `${geometry.drawWidth}px`,
                  height: `${geometry.drawHeight}px`,
                  maxWidth: 'none',
                  transform: `translate(-50%, -50%) rotate(${totalRotation}deg) scaleX(${flipH ? -1 : 1}) translate(${geometry.clampedPan.x}px, ${geometry.clampedPan.y}px)`,
                }}
                className="pointer-events-none absolute left-1/2 top-1/2 select-none"
              />
            )}

            {/* Circular avatar safe-area guide + subtle 1:1 rule-of-thirds grid */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/85 shadow-[0_0_0_9999px_rgba(14,36,30,0.42)]"
            />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, idx) => (
                <div key={idx} className="border border-white/10" />
              ))}
            </div>
          </div>
        </div>

        {/* Controls: Rotate / Flip / Reset + Zoom + Straighten */}
        <div className="space-y-3.5 rounded-xl border elara-hairline bg-elara-ivory/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setBaseRotation((r) => r - 90)}
                disabled={working}
                className="inline-flex items-center gap-1.5 rounded-lg border border-elara-forest/20 bg-white px-2.5 py-1.5 font-ui text-xs font-medium text-elara-dark transition-colors hover:bg-elara-ivory disabled:opacity-50"
              >
                <ArrowCounterClockwiseIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Rotate left
              </button>
              <button
                type="button"
                onClick={() => setBaseRotation((r) => r + 90)}
                disabled={working}
                className="inline-flex items-center gap-1.5 rounded-lg border border-elara-forest/20 bg-white px-2.5 py-1.5 font-ui text-xs font-medium text-elara-dark transition-colors hover:bg-elara-ivory disabled:opacity-50"
              >
                <ArrowClockwiseIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Rotate right
              </button>
              <button
                type="button"
                onClick={() => setFlipH((prev) => !prev)}
                aria-pressed={flipH}
                disabled={working}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-ui text-xs font-medium transition-colors disabled:opacity-50 ${
                  flipH
                    ? 'border-elara-forest bg-elara-forest/10 text-elara-forest'
                    : 'border-elara-forest/20 bg-white text-elara-dark hover:bg-elara-ivory'
                }`}
              >
                <FlipHorizontalIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Flip
              </button>
            </div>
            <button
              type="button"
              onClick={resetTransforms}
              disabled={working}
              className="inline-flex items-center gap-1 text-xs font-medium text-elara-muted underline underline-offset-4 hover:text-elara-dark disabled:opacity-50"
            >
              <ArrowsClockwiseIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              <label htmlFor="photo-zoom-slider" className="w-16 shrink-0 font-ui text-xs font-medium text-elara-charcoal/80">
                Zoom
              </label>
              <button
                type="button"
                aria-label="Zoom out"
                disabled={working || zoom <= 1}
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
                className="rounded-md p-1 text-elara-muted hover:bg-white hover:text-elara-dark disabled:opacity-40"
              >
                <MagnifyingGlassMinusIcon className="h-4 w-4" aria-hidden="true" />
              </button>
              <input
                id="photo-zoom-slider"
                type="range"
                min={1}
                max={3}
                step={0.02}
                value={zoom}
                disabled={working}
                onChange={(event) => setZoom(Number(event.target.value))}
                className="h-1.5 w-full cursor-pointer accent-elara-forest"
              />
              <button
                type="button"
                aria-label="Zoom in"
                disabled={working || zoom >= 3}
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
                className="rounded-md p-1 text-elara-muted hover:bg-white hover:text-elara-dark disabled:opacity-40"
              >
                <MagnifyingGlassPlusIcon className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="w-10 text-right font-ui text-xs tabular-nums text-elara-muted">
                {zoom.toFixed(1)}×
              </span>
            </div>

            <div className="flex items-center gap-3">
              <label htmlFor="photo-straighten-slider" className="w-16 shrink-0 font-ui text-xs font-medium text-elara-charcoal/80">
                Tilt
              </label>
              <input
                id="photo-straighten-slider"
                type="range"
                min={-45}
                max={45}
                step={1}
                value={straighten}
                disabled={working}
                onChange={(event) => setStraighten(Number(event.target.value))}
                className="h-1.5 w-full cursor-pointer accent-elara-forest"
              />
              <span className="w-10 text-right font-ui text-xs tabular-nums text-elara-muted">
                {straighten > 0 ? `+${straighten}°` : `${straighten}°`}
              </span>
            </div>
          </div>
        </div>

        {exportError && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            {exportError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={onChooseAnother}
            disabled={working}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-elara-forest underline underline-offset-4 hover:text-elara-dark disabled:opacity-50"
          >
            <UploadSimpleIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Choose another image
          </button>

          <div className="flex items-center gap-2.5">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={working}>
              Cancel
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleSave} disabled={working}>
              {working ? 'Saving…' : 'Save 1:1 photo'}
            </Button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}

export default ProfilePhotoEditorModal;
