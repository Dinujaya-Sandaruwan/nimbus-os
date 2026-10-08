import { LoaderCircle } from 'lucide-react';
import { memo, useState } from 'react';

import type { PivotStyleInfo } from '../../../shared/model/pivot';
import type { BorderEdge } from '../../../shared/model/styles';
import { cssColor } from '../../../shared/render/colors';
import { useBusy } from '../../../shared/ui/useBusy';
import { PIVOT_STYLE_NAMES, pivotStyleThumbnail } from '../styles';

import styles from './PivotStyleGallery.module.css';

type StyleOptions = Omit<PivotStyleInfo, 'name'>;

const W = 14;
const H = 8;
const ROWS = 5;
const COLS = 4;
const INK = '#000000';
const GROUPS = ['Light', 'Medium', 'Dark'] as const;

/** `PivotStyleMedium9` as the gallery's tip reads it: Pivot Style Medium 9. */
function pivotStyleLabel(name: string): string {
  return name ? name.replace(/^PivotStyle(\w+?)(\d+)$/, 'Pivot Style $1 $2') : 'None';
}

/** One style drawn small: each cell's fill, a dash for its text and its top and bottom borders. */
const Thumbnail = memo(function Thumbnail({
  name,
  options,
}: {
  name: string;
  options: StyleOptions;
}) {
  const fills = new Map<string, string>();
  const strokes = new Map<string, string>();
  const stroke = (color: string, width: number, d: string) => {
    const key = `${color} ${String(width)}`;
    strokes.set(key, `${strokes.get(key) ?? ''}${d}`);
  };
  const edge = (line: BorderEdge | null | undefined, x: number, y: number) => {
    const color = line && cssColor(line.color);
    if (color)
      stroke(color, line.style === 'double' ? 2 : 0.75, `M${String(x)} ${String(y)}h${String(W)}`);
  };
  pivotStyleThumbnail(name, options).forEach((row, r) =>
    row.forEach((format, c) => {
      const [x, y] = [c * W, r * H];
      const fill = cssColor(format.fill?.color);
      if (fill)
        fills.set(
          fill,
          `${fills.get(fill) ?? ''}M${String(x)} ${String(y)}h${String(W)}v${String(H)}h-${String(W)}z`,
        );
      const ink = cssColor(format.fontColor, INK) ?? INK;
      stroke(ink, format.bold ? 1.6 : 1, `M${String(x + 3)} ${String(y + H / 2)}h${String(W - 7)}`);
      edge(format.borderTop, x, y);
      edge(format.borderBottom, x, y + H);
    }),
  );
  return (
    <svg
      viewBox={`-1 -1 ${String(COLS * W + 2)} ${String(ROWS * H + 2)}`}
      width={COLS * W + 2}
      height={ROWS * H + 2}
      aria-hidden
    >
      <rect x={0} y={0} width={COLS * W} height={ROWS * H} fill="#ffffff" />
      {[...fills].map(([color, d]) => (
        <path key={`fill ${color}`} d={d} fill={color} />
      ))}
      {[...strokes].map(([key, d]) => {
        const [color, width] = key.split(' ');
        return <path key={key} d={d} fill="none" stroke={color} strokeWidth={width} />;
      })}
    </svg>
  );
});

/**
 * PivotTable Design's styles gallery: None, then the Light, Medium and Dark
 * styles drawn with the table's style options. Picking one shows a spinner
 * on it until the table has its new look, then the gallery closes.
 */
export function PivotStyleGallery({
  selected,
  options,
  onPick,
}: {
  selected: string;
  options: StyleOptions;
  onPick: (name: string) => void | Promise<void>;
}) {
  const [busy, run] = useBusy();
  const [picked, setPicked] = useState<string>();
  const tile = (name: string) => (
    <button
      key={name || 'none'}
      type="button"
      className={styles.tile}
      title={pivotStyleLabel(name)}
      aria-label={pivotStyleLabel(name)}
      aria-pressed={name === selected}
      aria-busy={(busy && picked === name) || undefined}
      disabled={busy && picked !== name}
      onClick={() => {
        if (busy) return;
        setPicked(name);
        run(() => onPick(name));
      }}
    >
      <Thumbnail name={name} options={options} />
      {busy && picked === name && (
        <span className={styles.spinner} aria-hidden>
          <LoaderCircle size={16} />
        </span>
      )}
    </button>
  );
  return (
    <div className={styles.gallery} role="group" aria-label="PivotTable Styles">
      {GROUPS.map((group) => (
        <section key={group}>
          <h3 className={styles.heading}>{group}</h3>
          <div className={styles.grid}>
            {group === 'Light' && tile('')}
            {PIVOT_STYLE_NAMES.filter((name) => name.startsWith(`PivotStyle${group}`)).map(tile)}
          </div>
        </section>
      ))}
    </div>
  );
}
