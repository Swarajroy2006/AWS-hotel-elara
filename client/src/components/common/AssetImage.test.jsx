import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AssetImage from './AssetImage.jsx';

describe('AssetImage behavior', () => {
  it('renders informative alt text, dimensions, and lazy loading', () => {
    render(
      <AssetImage
        src="/images/room-elara-suite.jpg"
        alt="The Elara Suite living salon"
        loading="lazy"
        width={800}
        height={600}
      />
    );
    const img = screen.getByRole('img', { name: /the elara suite living salon/i });
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('width', '800');
    expect(img).toHaveAttribute('height', '600');
  });

  it('supports decorative images with empty alt text', () => {
    const { container } = render(
      <AssetImage src="/images/hero-sanctuary.jpg" alt="" loading="eager" />
    );
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('alt', '');
    expect(img).toHaveAttribute('loading', 'eager');
  });

  it('falls back cleanly when the primary image fails to load', () => {
    render(<AssetImage src="https://example.invalid/broken.jpg" alt="Fallback test" />);
    const img = screen.getByRole('img', { name: /fallback test/i });
    fireEvent.error(img);
    expect(img).toHaveAttribute('data-image-state', 'fallback');
  });

  it('renders no image when room photography is absent or fails and fallback is disabled', () => {
    const { container, rerender } = render(
      <AssetImage
        src="https://example.invalid/broken-room.jpg"
        alt="Unavailable room"
        fallbackSrc={null}
      />
    );
    fireEvent.error(screen.getByRole('img', { name: 'Unavailable room' }));
    expect(container.querySelector('img')).not.toBeInTheDocument();

    rerender(<AssetImage src={null} alt="No room photo" fallbackSrc={null} />);
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });
});
