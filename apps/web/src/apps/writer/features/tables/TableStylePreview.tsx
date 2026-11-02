import { resolveColor, type ColorTheme } from '@/components/office/color';

import type { Border, StyleDef, TableRegion } from '../../shared/model/types';

import type { TableLook } from './tableCommands';
import styles from './TableTabs.module.css';

const ROWS = 5;
const COLUMNS = 5;

type Part = Exclude<TableRegion, 'wholeTable'>;

/** Which of a style's regions a cell of the preview falls in, weakest first. */
function regionsAt(row: number, column: number, look: TableLook): Part[] {
  const parts: Part[] = [];
  const bandColumn = column - (look.firstColumn ? 1 : 0);
  const bandRow = row - (look.firstRow ? 1 : 0);
  if (look.bandedColumns && bandColumn >= 0) parts.push(bandColumn % 2 ? 'band2Vert' : 'band1Vert');
  if (look.bandedRows && bandRow >= 0) parts.push(bandRow % 2 ? 'band2Horz' : 'band1Horz');
  if (look.firstColumn && column === 0) parts.push('firstCol');
  if (look.lastColumn && column === COLUMNS - 1) parts.push('lastCol');
  if (look.lastRow && row === ROWS - 1) parts.push('lastRow');
  if (look.firstRow && row === 0) parts.push('firstRow');
  return parts;
}

/** A table style drawn small, as the gallery shows it, with the table's options applied. */
export function TableStylePreview({
  def,
  look,
  theme,
}: {
  def: StyleDef;
  look: TableLook;
  theme: ColorTheme;
}) {
  const edge = (border: Border | undefined) =>
    border && border.style !== 'none'
      ? `1px solid ${resolveColor(border.color, theme) ?? '#000000'}`
      : undefined;
  const whole = def.table?.wholeTable;
  const cells = [];
  for (let row = 0; row < ROWS; row += 1) {
    for (let column = 0; column < COLUMNS; column += 1) {
      const parts = regionsAt(row, column, look).map((part) => def.table?.[part]);
      const shading = [...parts].reverse().find((part) => part?.shading)?.shading ?? whole?.shading;
      const text = [...parts].reverse().find((part) => part?.run?.color)?.run?.color;
      const heavy = parts.some((part) => part?.run?.bold);
      const side = (key: 'top' | 'bottom' | 'left' | 'right', between: 'insideH' | 'insideV') => {
        const onEdge =
          key === 'top'
            ? row === 0
            : key === 'bottom'
              ? row === ROWS - 1
              : key === 'left'
                ? column === 0
                : column === COLUMNS - 1;
        const own = [...parts].reverse().find((part) => part?.borders?.[key])?.borders?.[key];
        return edge(own ?? whole?.borders?.[onEdge ? key : between]);
      };
      cells.push(
        <span
          key={`${row}:${column}`}
          className={styles.previewCell}
          style={{
            background: resolveColor(shading, theme) ?? undefined,
            borderTop: side('top', 'insideH'),
            borderBottom: side('bottom', 'insideH'),
            borderLeft: side('left', 'insideV'),
            borderRight: side('right', 'insideV'),
          }}
        >
          <span
            className={styles.previewText}
            data-heavy={heavy || undefined}
            style={{ background: resolveColor(text, theme) ?? '#404040' }}
          />
        </span>,
      );
    }
  }
  return <span className={styles.preview}>{cells}</span>;
}
