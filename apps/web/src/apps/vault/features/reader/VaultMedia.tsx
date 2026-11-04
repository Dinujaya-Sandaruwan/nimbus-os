import { useEffect, useState, type ReactNode } from 'react';

import { useNearScreen } from '@/hooks/useNearScreen';

import { loadMedia, type MediaKind } from '../../shared/media';

import { useReaderEnv } from './env';
import mediaStyles from './Media.module.css';
import styles from './Reader.module.css';

interface VaultMediaProps {
  rel: string;
  kind: MediaKind;
  /** What it's called: its alias, or else the file's name. */
  name: string;
  width: number | null;
  /** Shown instead when it can't be played here. */
  fallback: ReactNode;
}

const PENDING_HEIGHT: Record<MediaKind, number> = { audio: 54, video: 180 };

/** Sound or video out of the vault in the browser's own player, read as it nears the screen. */
export function VaultMedia({ rel, kind, name, width, fallback }: VaultMediaProps) {
  const env = useReaderEnv();
  const [ref, near] = useNearScreen(env.scroller, '600px');
  const [wanted, setWanted] = useState(false);
  if (near && !wanted) setWanted(true);
  const [state, setState] = useState<{ rel: string; url: string | null } | null>(null);
  const [unplayable, setUnplayable] = useState<string | null>(null);

  const { io, root } = env;
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    let release: (() => void) | undefined;
    void loadMedia(io, `${root}/${rel}`).then((media) => {
      if (cancelled) {
        media?.release();
        return;
      }
      release = media?.release;
      setState({ rel, url: media?.url ?? null });
    });
    return () => {
      cancelled = true;
      release?.();
    };
  }, [wanted, io, root, rel]);

  const current = state?.rel === rel ? state : null;
  if (unplayable === rel || current?.url === null) return <>{fallback}</>;
  if (!current?.url) {
    return (
      <div
        ref={ref}
        className={styles.imagePlaceholder}
        style={{ minHeight: PENDING_HEIGHT[kind] }}
        role="img"
        aria-label={`Loading ${name}`}
      />
    );
  }
  if (kind === 'audio') {
    return (
      <div className={mediaStyles.audioBox}>
        <div className={mediaStyles.name}>{name}</div>
        <audio
          className={mediaStyles.audio}
          controls
          preload="metadata"
          src={current.url}
          aria-label={name}
          onError={() => setUnplayable(rel)}
        />
      </div>
    );
  }
  return (
    <video
      className={mediaStyles.video}
      controls
      playsInline
      preload="metadata"
      src={current.url}
      width={width ?? undefined}
      aria-label={name}
      onError={() => setUnplayable(rel)}
    />
  );
}
