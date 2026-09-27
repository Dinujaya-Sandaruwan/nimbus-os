/**
 * A colour channel: a track painted with what the channel does to the
 * current colour, a handle to drag, and the value to type.
 */
import { useState, type KeyboardEvent, type PointerEvent } from 'react';

import styles from './Panels.module.css';

interface Props {
  label: string;
  value: number;
  max: number;
  /** A CSS background for the track, left (0) to right (max). */
  track: string;
  unit?: string;
  onChange: (value: number) => void;
  /** Called when a drag or typed value ends, e.g. to note a used colour. */
  onDone?: () => void;
}

const clamp = (v: number, max: number) => Math.min(max, Math.max(0, Math.round(v)));

export function ChannelSlider({ label, value, max, track, unit, onChange, onDone }: Props) {
  const [draft, setDraft] = useState<string | null>(null);

  const report = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) onChange(clamp(((event.clientX - box.left) / box.width) * max, max));
  };
  const commitDraft = () => {
    const parsed = Number(draft);
    if (draft !== null && draft.trim() !== '' && Number.isFinite(parsed)) {
      onChange(clamp(parsed, max));
      onDone?.();
    }
    setDraft(null);
  };
  const step = (event: KeyboardEvent, delta: number) => {
    event.preventDefault();
    onChange(clamp(value + delta * (event.shiftKey ? 10 : 1), max));
  };

  return (
    <div className={styles.channel}>
      <span className={styles.channelLabel}>{label}</span>
      <div
        className={styles.channelTrack}
        style={{ background: track }}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          report(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) report(event);
        }}
        onPointerUp={() => onDone?.()}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowUp') step(event, 1);
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') step(event, -1);
        }}
        onKeyUp={() => onDone?.()}
      >
        <span className={styles.channelHandle} style={{ left: `${(value / max) * 100}%` }} />
      </div>
      <input
        className={styles.channelValue}
        aria-label={`${label} value`}
        inputMode="numeric"
        value={draft ?? String(value)}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commitDraft();
        }}
      />
      <span className={styles.channelUnit}>{unit}</span>
    </div>
  );
}
