import { memo } from 'react';

import type { OfficeTheme } from '@/components/office/theme';

import type { BorderEdge, BorderStyle } from '../../shared/model/styles';
import type { Table } from '../../shared/model/table';

import type { ThumbnailOptions } from './galleryOptions';

import { tableCellFormat } from './styles';

const ROWS = 5;
const COLS = 4;
const W = 14;
const H = 8;
const WIDTH: Partial<Record<BorderStyle, number>> = { medium: 1.5, thick: 2, double: 2 };

function sample(name: string | null, options: ThumbnailOptions): Table {
  const { headerRow, totalsRow, ...style } = options;
  return {
    id: 0,
    name: 'Thumbnail',
    range: { top: 0, left: 0, bottom: ROWS - 1, right: COLS - 1 },
    headerRow,
    totalsRow,
    columns: [],
    style: { ...style, name },
  };
}

/** Path data gathered per paint, so a thumbnail is a handful of elements, not hundreds. */
class Paths {
  readonly fills = new Map<string, string>();
  readonly strokes = new Map<string, string>();

  fill(color: string, x: number, y: number) {
    this.fills.set(
      color,
      `${this.fills.get(color) ?? ''}M${String(x)} ${String(y)}h${String(W)}v${String(H)}h-${String(W)}z`,
    );
  }

  stroke(color: string, width: number, x1: number, y1: number, x2: number, y2: number) {
    const key = `${color} ${String(width)}`;
    this.strokes.set(
      key,
      `${this.strokes.get(key) ?? ''}M${String(x1)} ${String(y1)}L${String(x2)} ${String(y2)}`,
    );
  }

  edge(edge: BorderEdge | null | undefined, x1: number, y1: number, x2: number, y2: number) {
    if (edge && typeof edge.color === 'string')
      this.stroke(edge.color, WIDTH[edge.style] ?? 0.75, x1, y1, x2, y2);
  }
}

/**
 * A table style drawn as the gallery draws it: a few rows and columns
 * with their fills and borders, and a dash for each cell's text. Memoised,
 * since picking a style redraws the gallery's sixty thumbnails otherwise.
 */
export const StyleThumbnail = memo(function StyleThumbnail({
  name,
  options,
  theme,
}: {
  name: string | null;
  options: ThumbnailOptions;
  theme: OfficeTheme;
}) {
  const table = sample(name, options);
  const paint = new Paths();
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++) {
      const format = tableCellFormat(table, row, col, theme);
      const [x, y] = [col * W, row * H];
      const fill = format.fill?.color;
      const ink = typeof format.fontColor === 'string' ? format.fontColor : theme.colors.dk1;
      if (typeof fill === 'string') paint.fill(fill, x, y);
      paint.stroke(ink, format.bold ? 1.6 : 1, x + 3, y + H / 2, x + W - 4, y + H / 2);
      paint.edge(format.borderTop, x, y, x + W, y);
      paint.edge(format.borderBottom, x, y + H, x + W, y + H);
      paint.edge(format.borderLeft, x, y, x, y + H);
      paint.edge(format.borderRight, x + W, y, x + W, y + H);
    }
  const paths = [
    ...[...paint.fills].map(([color, d]) => <path key={`fill ${color}`} d={d} fill={color} />),
    ...[...paint.strokes].map(([key, d]) => {
      const [color, width] = key.split(' ');
      return <path key={key} d={d} fill="none" stroke={color} strokeWidth={width} />;
    }),
  ];

  return (
    <svg
      viewBox={`-1 -1 ${String(COLS * W + 2)} ${String(ROWS * H + 2)}`}
      width={COLS * W + 2}
      height={ROWS * H + 2}
      aria-hidden
    >
      <rect x={0} y={0} width={COLS * W} height={ROWS * H} fill={theme.colors.lt1} />
      {paths}
    </svg>
  );
});
