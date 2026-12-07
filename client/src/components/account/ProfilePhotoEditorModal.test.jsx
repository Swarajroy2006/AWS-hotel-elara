import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ProfilePhotoEditorModal, {
  CROP_VIEWPORT_SIZE,
  OUTPUT_IMAGE_SIZE,
  computeCropGeometry,
} from './ProfilePhotoEditorModal.jsx';

describe('ProfilePhotoEditorModal', () => {
  it('computes 1:1 cover geometry and clamps pan within image bounds across rotations', () => {
    const base = computeCropGeometry({
      naturalWidth: 1200,
      naturalHeight: 800,
      viewportSize: CROP_VIEWPORT_SIZE,
      zoom: 1,
      rotationDegrees: 0,
      pan: { x: 999, y: 999 },
    });

    expect(base.drawHeight).toBeCloseTo(CROP_VIEWPORT_SIZE, 2);
    expect(base.drawWidth).toBeCloseTo(CROP_VIEWPORT_SIZE * 1.5, 2);
    expect(base.clampedPan.y).toBe(0);
    expect(base.clampedPan.x).toBeGreaterThan(0);

    const tilted = computeCropGeometry({
      naturalWidth: 1000,
      naturalHeight: 1000,
      viewportSize: CROP_VIEWPORT_SIZE,
      zoom: 1,
      rotationDegrees: 45,
      pan: { x: 50, y: 50 },
    });

    // At 45deg, coverFactor = sqrt(2), so minimum cover size scales up to eliminate corner gaps
    expect(tilted.drawWidth).toBeCloseTo(CROP_VIEWPORT_SIZE * Math.SQRT2, 1);
    expect(tilted.clampedPan).toEqual({ x: 0, y: 0 });
  });

  it('supports rotate, flip, zoom, reset, and exports a 600x600 1:1 JPEG file', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    const originalImage = globalThis.Image;
    globalThis.Image = class MockImage {
      constructor() {
        this.naturalWidth = 1000;
        this.naturalHeight = 800;
      }
      set src(value) {
        this._src = value;
        queueMicrotask(() => this.onload?.());
      }
      get src() {
        return this._src;
      }
    };

    const drawImage = vi.fn();
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({
        fillStyle: '',
        fillRect: vi.fn(),
        save: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        scale: vi.fn(),
        drawImage,
        restore: vi.fn(),
      });
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((callback) => {
        callback(new Blob(['fake-jpeg'], { type: 'image/jpeg' }));
      });

    try {
      render(
        <ProfilePhotoEditorModal
          open
          imageSrc="blob:preview"
          naturalSize={{ width: 1000, height: 800 }}
          onClose={vi.fn()}
          onChooseAnother={vi.fn()}
          onSave={onSave}
        />
      );

      expect(screen.getByRole('dialog', { name: /crop & adjust \(1:1\)/i })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Rotate right' }));
      const flipButton = screen.getByRole('button', { name: 'Flip' });
      await user.click(flipButton);
      expect(flipButton).toHaveAttribute('aria-pressed', 'true');

      await user.click(screen.getByRole('button', { name: 'Zoom in' }));
      expect(screen.getByText('1.2×')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Tilt'), { target: { value: '12' } });
      expect(screen.getByText('+12°')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Reset' }));
      expect(flipButton).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByText('1.0×')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Save 1:1 photo' }));

      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
      const savedFile = onSave.mock.calls[0][0];
      expect(savedFile).toBeInstanceOf(File);
      expect(savedFile.type).toBe('image/jpeg');
      expect(savedFile.name).toBe('profile-photo-1x1.jpg');
      expect(drawImage).toHaveBeenCalled();

      // Verify the canvas created was 600x600 (1:1)
      const canvasInstance = getContextSpy.mock.instances[0];
      expect(canvasInstance.width).toBe(OUTPUT_IMAGE_SIZE);
      expect(canvasInstance.height).toBe(OUTPUT_IMAGE_SIZE);
    } finally {
      globalThis.Image = originalImage;
      getContextSpy.mockRestore();
      toBlobSpy.mockRestore();
    }
  });
});
