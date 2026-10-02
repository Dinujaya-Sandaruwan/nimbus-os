import type { TabAlign } from '../../shared/model/types';

import type { IndentMarker, Tick } from './ruler';
import styles from './Ruler.module.css';

/** A tab stop as Word draws it: an L for a left stop, ⊥ for a centred one and so on. */
export function TabMark({ align }: { align: TabAlign }) {
  const path = {
    left: 'M1.5 0V8.5H9',
    center: 'M5 0V8.5M1 8.5H9',
    right: 'M8.5 0V8.5H1',
    decimal: 'M5 0V8.5M1 8.5H9',
    bar: 'M5 0V10',
  }[align];
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.6" />
      {align === 'decimal' && <circle cx="8" cy="5" r="1" fill="currentColor" />}
    </svg>
  );
}

const HOUSE_DOWN = '0.5,0.5 8.5,0.5 8.5,4 4.5,8 0.5,4';
const HOUSE_UP = '4.5,0.5 8.5,4.5 8.5,7.5 0.5,7.5 0.5,4.5';

/** The indent markers' shapes: houses pointing at the text, and the box under them. */
export function IndentShape({ marker }: { marker: IndentMarker }) {
  if (marker === 'left')
    return (
      <svg width="9" height="5" viewBox="0 0 9 5" aria-hidden>
        <rect x="0.5" y="0.5" width="8" height="4" className={styles.shape} />
      </svg>
    );
  return (
    <svg width="9" height="8.5" viewBox="0 0 9 8.5" aria-hidden>
      <polygon points={marker === 'first' ? HOUSE_DOWN : HOUSE_UP} className={styles.shape} />
    </svg>
  );
}

/**
 * A ruler's marks and numbers, `scale` pixels to the point from `origin`,
 * along its length and `thick` across; upright text either way.
 */
export function Ticks({
  ticks,
  origin,
  scale,
  length,
  thick,
  vertical = false,
}: {
  ticks: Tick[];
  origin: number;
  scale: number;
  length: number;
  thick: number;
  vertical?: boolean;
}) {
  const mid = thick / 2;
  const [width, height] = vertical ? [thick, length] : [length, thick];
  return (
    <svg className={styles.ticks} width={width} height={height} aria-hidden>
      {ticks.map(({ pos, level, label }) => {
        const at = Math.round(origin + pos * scale) + 0.5;
        if (label !== undefined)
          return (
            <text
              key={pos}
              x={vertical ? mid : at}
              y={vertical ? at : mid}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {label}
            </text>
          );
        const half = level === 1 ? 3 : 1.5;
        return vertical ? (
          <line key={pos} x1={mid - half} x2={mid + half} y1={at} y2={at} />
        ) : (
          <line key={pos} x1={at} x2={at} y1={mid - half} y2={mid + half} />
        );
      })}
    </svg>
  );
}
