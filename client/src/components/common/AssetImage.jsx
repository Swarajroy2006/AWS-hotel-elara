import { useEffect, useState } from 'react';
import { MEDIA_ASSETS, resolveMediaImage } from '../../constants/media.js';

const FALLBACK_IMAGE = MEDIA_ASSETS.aboutArchitecture;

export function AssetImage({ src, alt, fallbackSrc = FALLBACK_IMAGE, ...props }) {
  const [state, setState] = useState(src ? 'loading' : 'fallback');

  useEffect(() => {
    setState(src ? 'loading' : 'fallback');
  }, [src]);

  const resolvedFallback = resolveMediaImage(fallbackSrc);
  const source = !src || state === 'fallback' || state === 'error'
    ? resolvedFallback
    : resolveMediaImage(src);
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
