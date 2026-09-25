import { useId } from 'react';

import styles from './Monitor.module.css';

export interface Series {
  label: string;
  color: string;
  values: number[];
}

interface ChartProps {
  series: Series[];
  /** Fixed scale (e.g. 100 for percentages); otherwise fits the data. */
  max?: number;
  /** Samples shown across the width. */
  length: number;
  /** Stack series on top of each other instead of overlapping them. */
  stacked?: boolean;
  label: string;
}

/** A history graph drawn as filled areas, newest sample on the right. */
export function Chart({ series, max, length, stacked = false, label }: ChartProps) {
  const id = useId().replace(/:/g, '');
  const width = 300;
  const height = 100;
  const totals = Array.from({ length }, (_, i) =>
    series.reduce((sum, s) => sum + (s.values[s.values.length - length + i] ?? 0), 0),
  );
  const peak = max ?? Math.max(1, ...(stacked ? totals : series.flatMap((s) => s.values))) * 1.15;
  const x = (i: number) => (i / Math.max(1, length - 1)) * width;
  const y = (v: number) => height - Math.min(1, v / peak) * height;

  const base = new Array<number>(length).fill(0);
  const shapes = series.map((s) => {
    const offset = s.values.length - length;
    const top = base.map((b, i) => b + (s.values[offset + i] ?? 0));
    const lower = [...base];
    if (stacked) top.forEach((v, i) => (base[i] = v));
    const floor = stacked ? lower : new Array<number>(length).fill(0);
    const line = top.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const area = `${line} ${floor
      .map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .reverse()
      .join(' ')}`;
    return { ...s, line, area };
  });

  return (
    <svg
      className={styles.chart}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      <defs>
        {shapes.map((s, i) => (
          <linearGradient key={s.label} id={`${id}-${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={s.color} stopOpacity="0.55" />
            <stop offset="1" stopColor={s.color} stopOpacity="0.12" />
          </linearGradient>
        ))}
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line
          key={f}
          className={styles.gridLine}
          x1="0"
          x2={width}
          y1={height * f}
          y2={height * f}
        />
      ))}
      {shapes.map((s, i) => (
        <g key={s.label}>
          <polygon points={s.area} fill={`url(#${id}-${i})`} />
          <polyline
            points={s.line}
            fill="none"
            stroke={s.color}
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ))}
    </svg>
  );
}
