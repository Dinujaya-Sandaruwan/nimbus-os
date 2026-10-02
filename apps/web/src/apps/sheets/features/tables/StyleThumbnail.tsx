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

function line(edge: BorderEdge | null | undefined, x1: number, y1: number, x2: number, y2: number) {
  if (!edge) return null;
  return (
    <line
      key={`${String(x1)},${String(y1)},${String(x2)},${String(y2)}`}
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={typeof edge.color === 'string' ? edge.color : undefined}
      strokeWidth={WIDTH[edge.style] ?? 0.75}
    />
  );
}

/**
 * A table style drawn as the gallery draws it: a few rows and columns
 * with their fills and borders, and a dash for each cell's text.
 */
export function StyleThumbnail({
  name,
  options,
  theme,
}: {
  name: string | null;
  options: ThumbnailOptions;
  theme: OfficeTheme;
}) {
  const table = sample(name, options);
  const cells = [];
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++) {
      const format = tableCellFormat(table, row, col, theme);
      const [x, y] = [col * W, row * H];
      const fill = format.fill?.color;
      const ink = typeof format.fontColor === 'string' ? format.fontColor : theme.colors.dk1;
      cells.push(
        <g key={`${String(row)}-${String(col)}`}>
          {typeof fill === 'string' && <rect x={x} y={y} width={W} height={H} fill={fill} />}
          <line
            x1={x + 3}
            y1={y + H / 2}
            x2={x + W - 4}
            y2={y + H / 2}
            stroke={ink}
            strokeWidth={format.bold ? 1.6 : 1}
          />
          {line(format.borderTop, x, y, x + W, y)}
          {line(format.borderBottom, x, y + H, x + W, y + H)}
          {line(format.borderLeft, x, y, x, y + H)}
          {line(format.borderRight, x + W, y, x + W, y + H)}
        </g>,
      );
    }
  return (
    <svg
      viewBox={`-1 -1 ${String(COLS * W + 2)} ${String(ROWS * H + 2)}`}
      width={COLS * W + 2}
      height={ROWS * H + 2}
      aria-hidden
    >
      <rect x={0} y={0} width={COLS * W} height={ROWS * H} fill={theme.colors.lt1} />
      {cells}
    </svg>
  );
}
