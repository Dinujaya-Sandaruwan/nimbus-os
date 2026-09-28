import { Podcast } from 'lucide-react';
import { useState, type CSSProperties } from 'react';

import { artworkAt } from '../directory/itunes';
import styles from '../Pages.module.css';

import { placeholderColors } from './format';

/** A show's or episode's artwork, with coloured placeholder while missing. */
export function Artwork({
  src,
  name,
  size,
  className,
}: {
  src?: string | undefined;
  name: string;
  size: number;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const [a, b] = placeholderColors(name);
  // Apple's artwork comes in any size; ask for one that suits the space.
  const url = src ? (artworkAt(src, size > 200 ? 600 : size > 80 ? 300 : 160) ?? src) : undefined;
  const shown = url && failed !== url ? url : undefined;
  return (
    <div
      className={`${styles.artwork} ${className ?? ''}`}
      style={{ width: size, height: size, '--art-a': a, '--art-b': b } as CSSProperties}
    >
      {shown ? (
        <img
          src={shown}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(shown)}
        />
      ) : (
        <Podcast size={Math.round(size * 0.42)} strokeWidth={1.6} />
      )}
    </div>
  );
}
