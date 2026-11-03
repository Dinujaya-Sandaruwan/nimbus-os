/**
 * The big picture of the song. While a streamed song is current this is also a
 * slot for YouTube's player, which sits exactly over it, so the player *is* the
 * artwork; the thumbnail only shows until it's on screen.
 */
import { useRef } from 'react';

import type { Track } from '@/stores/player';

import { Cover } from '../covers/Cover';
import { useSlot } from '../stage';
import { isStream } from '../types';

import styles from './ArtWell.module.css';

export const SLOT_RAIL = 1;
export const SLOT_NOW_PLAYING = 2;

export function ArtWell({
  track,
  priority,
  className,
}: {
  track: Track | null;
  priority: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const stream = isStream(track);
  useSlot(ref, stream, priority);
  return (
    <div
      ref={ref}
      className={`${styles.well} ${className ?? ''}`}
      data-stream={stream || undefined}
    >
      {track && <Cover track={track} fill />}
    </div>
  );
}
