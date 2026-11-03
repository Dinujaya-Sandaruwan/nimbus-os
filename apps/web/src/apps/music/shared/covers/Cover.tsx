/**
 * A square cover: the song's own picture, one found online, or a drawn one, in
 * that order. Online searches wait until the cover is actually on screen.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import type { Track } from '@/stores/player';

import { isStream } from '../types';

import { generatedCover, smallThumbnail } from './generated';
import { cachedCover, lookupCover } from './lookup';
import styles from './Cover.module.css';

/** YouTube answers a missing size with a placeholder this small, not an error. */
const PLACEHOLDER_WIDTH = 120;

export type CoverTrack = Pick<Track, 'title' | 'artist' | 'album'> &
  Partial<Pick<Track, 'artwork' | 'path'>>;

interface CoverProps {
  track: CoverTrack;
  /** Names the drawn cover instead of the song, e.g. for an album or artist. */
  label?: string | undefined;
  /** Small covers use a smaller picture. */
  size?: 'small' | 'large';
  /** Fills its parent rather than keeping square, for behind the video player. */
  fill?: boolean;
  /** Leave online services out of it, e.g. for a whole artist. */
  offline?: boolean;
  className?: string | undefined;
}

function CoverPicture({ track, label, size = 'large', fill, offline, className }: CoverProps) {
  const element = useRef<HTMLSpanElement>(null);
  const query = useMemo(
    () => ({ title: track.title, artist: track.artist, album: track.album }),
    [track.title, track.artist, track.album],
  );
  const needsLookup = !track.artwork && !offline && !isStream(track.path);
  const [found, setFound] = useState<string | null | undefined>(() =>
    needsLookup ? cachedCover(query) : null,
  );
  const [broken, setBroken] = useState<readonly string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const target = element.current;
    if (found !== undefined || !target || typeof IntersectionObserver === 'undefined') return;
    let current = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void lookupCover(query).then((url) => {
          if (current) setFound(url);
        });
      },
      { rootMargin: '120px' },
    );
    observer.observe(target);
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [found, query]);

  const drawn = useMemo(
    () => generatedCover(label ?? track.title, label ? '' : track.artist),
    [label, track.title, track.artist],
  );
  const candidates = [
    track.artwork && size === 'small' ? smallThumbnail(track.artwork) : track.artwork,
    track.artwork ? smallThumbnail(track.artwork) : undefined,
    found ?? undefined,
    drawn,
  ];
  const src = candidates.find((c) => c && !broken.includes(c)) ?? drawn;

  return (
    <span
      ref={element}
      className={`${styles.cover} ${className ?? ''}`}
      data-fill={fill || undefined}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        loading="lazy"
        decoding="async"
        data-loaded={loaded || undefined}
        onLoad={(event) => {
          const picture = event.currentTarget;
          if (src.includes('i.ytimg.com') && picture.naturalWidth <= PLACEHOLDER_WIDTH) {
            setBroken((b) => [...b, src]);
          } else setLoaded(true);
        }}
        onError={() => setBroken((b) => [...b, src])}
      />
    </span>
  );
}

/** Any change of song starts the search for its picture over. */
export function Cover(props: CoverProps) {
  const { track, label } = props;
  const key = [track.artwork, track.title, track.artist, track.album, label].join('\u0000');
  return <CoverPicture key={key} {...props} />;
}
