import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import styles from '../chrome.module.css';

interface Props {
  value: number;
  /** What's at a given point, shown above the pointer. */
  tip: (fraction: number) => string;
  onSeek: (fraction: number) => void;
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** The reading progress line: hover to see where a point is, click or drag to go there. */
export function Scrubber({ value, tip, onSeek }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const track = useRef<HTMLDivElement>(null);

  const fractionAt = (event: PointerEvent) => {
    const box = track.current?.getBoundingClientRect();
    return box ? clamp((event.clientX - box.left) / Math.max(1, box.width)) : 0;
  };

  const shown = drag ?? value;
  const tipAt = drag ?? hover;

  return (
    <div
      className={styles.scrubber}
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label="Position in book"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setDrag(fractionAt(event));
      }}
      onPointerMove={(event) => {
        const at = fractionAt(event);
        setHover(at);
        if (drag !== null) setDrag(at);
      }}
      onPointerUp={(event) => {
        if (drag === null) return;
        setDrag(null);
        onSeek(fractionAt(event));
      }}
      onPointerCancel={() => {
        setDrag(null);
      }}
      onPointerLeave={() => {
        setHover(null);
      }}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        event.stopPropagation();
        onSeek(clamp(value + (event.key === 'ArrowLeft' ? -0.01 : 0.01)));
      }}
    >
      <div className={styles.scrubberTrack}>
        <div className={styles.scrubberFill} style={{ width: `${String(shown * 100)}%` }} />
        <div className={styles.scrubberThumb} style={{ left: `${String(shown * 100)}%` }} />
      </div>
      {tipAt !== null && (
        <div className={styles.scrubberTip} style={{ left: `${String(tipAt * 100)}%` }}>
          {tip(tipAt)}
        </div>
      )}
    </div>
  );
}
