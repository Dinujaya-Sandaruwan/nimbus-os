import type { CSSProperties } from 'react';

import { colorHex, masterOf } from '../model/resolve';
import type { Color, Deck, LineStyle, Surface, TableCell, TableElement } from '../model/types';

import { fillCss } from './fill';
import styles from './slide.module.css';
import { TextView } from './text';

export const TABLE_STYLES = [
  {
    id: '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}',
    name: 'Medium Style 2, Accent 1',
    accent: 'accent1',
  },
  {
    id: '{21E4AEA4-8DFA-4A89-87EB-49C32662AFE0}',
    name: 'Medium Style 2, Accent 2',
    accent: 'accent2',
  },
  {
    id: '{F5AB1C69-6EDB-4FF4-983F-18BD219EF322}',
    name: 'Medium Style 2, Accent 3',
    accent: 'accent3',
  },
  {
    id: '{00A15C55-8517-42AA-B614-E9B94910E393}',
    name: 'Medium Style 2, Accent 4',
    accent: 'accent4',
  },
  {
    id: '{7DF18680-E054-41AD-8BC1-D1AEF772440D}',
    name: 'Medium Style 2, Accent 5',
    accent: 'accent5',
  },
  {
    id: '{93296810-A885-4BE3-A3E7-6D5BEEA58F35}',
    name: 'Medium Style 2, Accent 6',
    accent: 'accent6',
  },
  { id: '{5940675A-B579-460E-94D1-54222C63F5DA}', name: 'Table Grid', accent: 'grid' },
  { id: '{2D5ABB26-0587-4C30-8999-92F81FD0307C}', name: 'No Style, No Grid', accent: 'none' },
] as const;

export const DEFAULT_TABLE_STYLE = TABLE_STYLES[0].id;

export interface CellLook {
  fill?: Color;
  color?: Color;
  bold?: boolean;
  border?: Color;
}

/** What a built-in table style gives a cell, by the banding the table turns on. */
export function cellLook(table: TableElement, row: number, col: number): CellLook {
  const style = TABLE_STYLES.find((each) => each.id === table.styleId);
  if (table.styleId && !style) return {};
  const accent = style?.accent ?? 'accent1';
  if (accent === 'none') return {};
  if (accent === 'grid') return { border: 'text1' };
  const lastRow = row === table.rows.length - 1;
  if (table.firstRow && row === 0)
    return { fill: accent, color: 'background1', bold: true, border: 'background1' };
  if (table.lastRow && lastRow)
    return { fill: accent, color: 'background1', bold: true, border: 'background1' };
  if (table.firstCol && col === 0)
    return { fill: accent, color: 'background1', bold: true, border: 'background1' };
  const band = table.bandRow && (row - (table.firstRow ? 1 : 0)) % 2 === 0;
  return { fill: `${accent}+${band ? 60 : 80}`, color: 'text1', border: 'background1' };
}

function borderCss(
  line: LineStyle | undefined,
  fallback: Color | undefined,
  master: ReturnType<typeof masterOf>,
) {
  if (line) {
    if (line.fill?.type !== 'solid') return 'none';
    return `${line.width ?? 1}px solid ${colorHex(line.fill.color, master)}`;
  }
  return fallback ? `1px solid ${colorHex(fallback, master)}` : 'none';
}

export interface TableViewProps {
  deck: Deck;
  surface: Surface;
  table: TableElement;
  number: number;
  /** Puts the text editor in the cell being edited, or marks selected cells. */
  cellSlot?: (row: number, col: number, cell: TableCell) => React.ReactNode | undefined;
  isCellSelected?: (row: number, col: number) => boolean;
}

export function TableView({
  deck,
  surface,
  table,
  number,
  cellSlot,
  isCellSelected,
}: TableViewProps) {
  const master = masterOf(deck, surface);
  return (
    <table className={styles.table} style={{ width: table.cols.reduce((a, b) => a + b, 0) }}>
      <colgroup>
        {table.cols.map((width, index) => (
          <col key={index} style={{ width }} />
        ))}
      </colgroup>
      <tbody>
        {table.rows.map((row, r) => (
          <tr key={r} style={{ height: row.h }}>
            {row.cells.map((cell, c) => {
              if (cell.hMerge || cell.vMerge) return null;
              const look = cellLook(table, r, c);
              const fill =
                cell.fill ?? (look.fill ? { type: 'solid' as const, color: look.fill } : undefined);
              const css: CSSProperties = {
                ...fillCss(fill, master, deck),
                borderLeft: borderCss(cell.borders?.l, look.border, master),
                borderRight: borderCss(cell.borders?.r, look.border, master),
                borderTop: borderCss(cell.borders?.t, look.border, master),
                borderBottom: borderCss(cell.borders?.b, look.border, master),
                verticalAlign:
                  cell.anchor === 'ctr' ? 'middle' : cell.anchor === 'b' ? 'bottom' : 'top',
                ...(look.color ? { color: colorHex(look.color, master) } : {}),
                ...(look.bold ? { fontWeight: 700 } : {}),
              };
              const slot = cellSlot?.(r, c, cell);
              return (
                <td
                  key={c}
                  data-cell={`${r}:${c}`}
                  className={isCellSelected?.(r, c) ? styles.cellSelected : undefined}
                  style={css}
                  {...(cell.gridSpan && cell.gridSpan > 1 ? { colSpan: cell.gridSpan } : {})}
                  {...(cell.rowSpan && cell.rowSpan > 1 ? { rowSpan: cell.rowSpan } : {})}
                >
                  {slot ?? (
                    <TextView
                      deck={deck}
                      surface={surface}
                      ph={undefined}
                      text={cellText(cell, look)}
                      showPrompt={false}
                      number={number}
                      noFit
                      style={{ height: 'auto', position: 'static', padding: '3.6px 7.2px' }}
                    />
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A cell's text with the table style's colour and weight as its defaults. */
export function cellText(cell: TableCell, look: CellLook) {
  if (!look.color && !look.bold) return cell.text;
  const base = {
    ...(look.color ? { color: look.color } : {}),
    ...(look.bold ? { bold: true } : {}),
  };
  return {
    ...cell.text,
    list: Array.from({ length: 9 }, (_, level) => ({ ...base, ...cell.text.list?.[level] })),
  };
}
