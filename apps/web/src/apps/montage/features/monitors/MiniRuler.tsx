/**
 * The strip under a monitor's picture: its whole length, the in-to-out
 * range, markers and the playhead. Dragging on it scrubs.
 */
import { useRef } from 'react';

import { markerColor } from '../../shared/model/labels';
import type { Marker } from '../../shared/model/types';
import styles from './Monitor.module.css';

interface Props {
  /** Frames the strip spans. */
  length: number;
  frame: number;
  inPoint: number | null;
  outPoint: number | null;
  /** Marker frames and colours. */
  markers: readonly Pick<Marker, 'id' | 'time' | 'color'>[];
  onSeek: (frame: number) => void;
}

export function MiniRuler({ length, frame, inPoint, outPoint, markers, onSeek }: Props) {
  const strip = useRef<HTMLDivElement>(null);
  const span = Math.max(1, length);
  const percent = (f: number) => `${String((Math.min(span, Math.max(0, f)) / span) * 100)}%`;

  const seek = (clientX: number) => {
    const box = strip.current?.getBoundingClientRect();
    if (!box?.width) return;
    const at = ((clientX - box.left) / box.width) * span;
    onSeek(Math.min(span - 1, Math.max(0, Math.floor(at))));
  };

  const marked = inPoint !== null || outPoint !== null;
  const from = inPoint ?? 0;
  const to = outPoint ?? span;

  return (
    <div
      ref={strip}
      className={styles.ruler}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        seek(event.clientX);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) seek(event.clientX);
      }}
    >
      <div className={styles.rulerTrack} />
      {marked && to > from && (
        <div
          className={styles.rulerRange}
          style={{ left: percent(from), width: `calc(${percent(to)} - ${percent(from)})` }}
        />
      )}
      {markers.map((marker) => (
        <div
          key={marker.id}
          className={styles.rulerMarker}
          style={{ left: percent(marker.time), background: markerColor(marker.color) }}
        />
      ))}
      <div className={styles.rulerHead} style={{ left: percent(frame) }} />
    </div>
  );
}
