import { useEffect, useState } from 'react';
import { MEDIA_ASSETS, resolveMediaImage } from '../../constants/media.js';

const FALLBACK_IMAGE = MEDIA_ASSETS.aboutArchitecture;

export function AssetImage({ src, alt, fallbackSrc = FALLBACK_IMAGE, ...props }) {
  const hasFallback = fallbackSrc !== null;
  const [state, setState] = useState(src ? 'loading' : hasFallback ? 'fallback' : 'error');

  useEffect(() => {
    setState(src ? 'loading' : hasFallback ? 'fallback' : 'error');
  }, [src, hasFallback]);

  const resolvedFallback = hasFallback ? resolveMediaImage(fallbackSrc) : null;
  const useFallback = !src || state === 'fallback' || state === 'error';
  if (useFallback && !hasFallback) return null;

  const source = useFallback ? resolvedFallback : resolveMediaImage(src);
  return (
    <img
      {...props}
      src={source}
      alt={alt}
      width={props.width || 1600}
      height={props.height || 1200}
      decoding="async"
      onLoad={() => setState((current) => current === 'loading' ? 'loaded' : current)}
      onError={() => {
        setState(source === resolvedFallback ? 'error' : 'fallback');
      }}
      data-image-state={state}
    />
  );
}

export default AssetImage;
