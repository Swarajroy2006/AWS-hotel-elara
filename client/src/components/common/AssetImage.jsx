import { useEffect, useState } from 'react';

const FALLBACK_IMAGE = '/images/about-architecture.jpg';

export function AssetImage({ src, alt, fallbackSrc = FALLBACK_IMAGE, ...props }) {
  const [state, setState] = useState(src ? 'loading' : 'fallback');

  useEffect(() => {
    setState(src ? 'loading' : 'fallback');
  }, [src]);

  const source = !src || state === 'fallback' || state === 'error' ? fallbackSrc : src;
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
        setState(source === fallbackSrc ? 'error' : 'fallback');
      }}
      data-image-state={state}
    />
  );
}

export default AssetImage;
