import { useEffect, useState } from 'react';

import { useNearScreen } from '@/hooks/useNearScreen';

import { useReaderEnv } from './env';
import { imageType } from './images';
import { ZoomableImage } from './Lightbox';
import styles from './Reader.module.css';

interface VaultImageProps {
  rel: string;
  alt: string;
  width: number | null;
  height: number | null;
}

/** An image out of the vault, read only as it nears the screen. */
export function VaultImage({ rel, alt, width, height }: VaultImageProps) {
  const env = useReaderEnv();
  const [ref, near] = useNearScreen(env.scroller, '600px');
  const [state, setState] = useState<{ rel: string; url: string | null; failed: boolean } | null>(
    null,
  );
  const [wanted, setWanted] = useState(false);
  if (near && !wanted) setWanted(true);

  const { io, root } = env;
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    let url: string | null = null;
    io.read(`${root}/${rel}`).then(
      (bytes) => {
        if (cancelled) return;
        url = URL.createObjectURL(new Blob([bytes.slice()], { type: imageType(rel) }));
        setState({ rel, url, failed: false });
      },
      () => {
        if (!cancelled) setState({ rel, url: null, failed: true });
      },
    );
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [wanted, io, root, rel]);

  const current = state?.rel === rel ? state : null;
  if (current?.failed) {
    return <span className={styles.missingEmbed}>Couldn’t load {alt || rel}</span>;
  }
  if (!current?.url) {
    return (
      <div
        ref={ref}
        className={styles.imagePlaceholder}
        style={{ width: width ?? undefined, height: height ?? undefined }}
        role="img"
        aria-label={`Loading ${alt || rel}`}
      />
    );
  }
  return (
    <ZoomableImage
      src={current.url}
      alt={alt}
      width={width ?? undefined}
      height={height ?? undefined}
    />
  );
}
