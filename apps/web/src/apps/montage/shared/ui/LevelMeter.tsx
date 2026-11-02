/**
 * Vertical audio meters, one bar per channel, redrawn every animation
 * frame from `read` without re-rendering React. Each bar holds its peak,
 * and a lamp on top latches when the channel clips; click it to reset.
 */
import { useEffect, useRef } from 'react';

import styles from './LevelMeter.module.css';
import { clips, holdPeak, meterFraction, METER_MARKS, type Peak } from './meter';

interface Props {
  /** Levels in dBFS per channel, or null when nothing is playing. */
  read: () => readonly number[] | null;
  channels?: number;
  /** Show the dB marks beside the bars. */
  scale?: boolean;
  label?: string;
}

export function LevelMeter({ read, channels = 2, scale = false, label = 'Level' }: Props) {
  const fills = useRef<(HTMLDivElement | null)[]>([]);
  const peaks = useRef<(HTMLDivElement | null)[]>([]);
  const lamps = useRef<(HTMLButtonElement | null)[]>([]);
  const reader = useRef(read);
  useEffect(() => {
    reader.current = read;
  }, [read]);

  useEffect(() => {
    const held: Peak[] = Array.from({ length: channels }, () => ({ db: -Infinity, at: 0 }));
    let frame = 0;
    const draw = () => {
      const levels = reader.current() ?? [];
      const now = performance.now() / 1000;
      for (let c = 0; c < channels; c++) {
        const db = levels[c] ?? -Infinity;
        const peak = holdPeak(held[c] ?? { db, at: now }, db, now);
        held[c] = peak;
        const fill = fills.current[c];
        if (fill) fill.style.clipPath = `inset(${String((1 - meterFraction(db)) * 100)}% 0 0 0)`;
        const mark = peaks.current[c];
        if (mark) {
          const at = meterFraction(peak.db);
          mark.style.bottom = `${String(at * 100)}%`;
          mark.hidden = at <= 0;
        }
        const lamp = lamps.current[c];
        if (lamp && clips(db)) lamp.dataset.clipped = '';
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [channels]);

  const bars = Array.from({ length: channels }, (_, c) => c);
  return (
    <div className={styles.meter} role="meter" aria-label={label}>
      <div className={styles.bars}>
        {bars.map((c) => (
          <div key={c} className={styles.channel}>
            <button
              type="button"
              className={styles.lamp}
              aria-label="Reset clipping"
              ref={(node) => {
                lamps.current[c] = node;
              }}
              onClick={(event) => {
                delete event.currentTarget.dataset.clipped;
              }}
            />
            <div className={styles.bar}>
              <div
                className={styles.fill}
                ref={(node) => {
                  fills.current[c] = node;
                }}
              />
              <div
                className={styles.peak}
                hidden
                ref={(node) => {
                  peaks.current[c] = node;
                }}
              />
            </div>
          </div>
        ))}
      </div>
      {scale && (
        <div className={styles.scale} aria-hidden>
          {METER_MARKS.map((db) => (
            <span key={db} style={{ bottom: `${String(meterFraction(db) * 100)}%` }}>
              {db}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
