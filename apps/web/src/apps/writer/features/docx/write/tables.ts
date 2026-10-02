import type { Node as PMNode } from 'prosemirror-model';
import { TableMap } from 'prosemirror-tables';

import { schema } from '../../../shared/model/schema';
import type { TableBorders } from '../../../shared/model/types';
import { el, val, type AttrValue, type Markup } from '../xml';

import type { WriteContext } from './context';
import { shading, tableBorders, twips } from './properties';

/**
 * Tables as `w:tbl`: a grid of column widths, then rows of cells. A cell
 * spanning rows starts a vertical merge that the cells below it continue,
 * as Word has no row span; one spanning columns spans that many of the grid.
 */

/** Twips in a CSS pixel, as Writer keeps column widths. */
const TWIPS_PER_PX = 15;

export interface CellMargins {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

interface TableAttrs {
  style: string;
  width: number | null;
  align: 'left' | 'center' | 'right';
  indent: number;
  look: Record<string, boolean>;
  borders: TableBorders | null;
  cellMargins: CellMargins | null;
  layout: 'fixed' | 'autofit';
}

/** Each column's width in twips, from the cells' widths, sharing the text width where unset. */
export function gridColumns(table: PMNode, map: TableMap, textWidth: number): number[] {
  const columns: (number | null)[] = Array.from({ length: map.width }, () => null);
  for (let i = 0; i < map.map.length; i++) {
    const column = i % map.width;
    if (columns[column] !== null) continue;
    const pos = map.map[i];
    if (pos === undefined) continue;
    const cell = table.nodeAt(pos);
    const rect = map.findCell(pos);
    const widths = cell?.attrs.colwidth as number[] | null | undefined;
    const width = widths?.[column - rect.left];
    if (width) columns[column] = Math.round(width * TWIPS_PER_PX);
  }
  const known = columns.reduce<number>((sum, width) => sum + (width ?? 0), 0);
  const unknown = columns.filter((width) => width === null).length;
  const share = unknown ? Math.max(Math.round((twips(textWidth) - known) / unknown), 360) : 0;
  return columns.map((width) => width ?? share);
}

const margins = (name: string, value: CellMargins | null) =>
  value &&
  el(
    name,
    {},
    (['top', 'left', 'bottom', 'right'] as const).map(
      (side) =>
        value[side] !== undefined &&
        el(`w:${side}`, { 'w:w': twips(value[side] ?? 0), 'w:type': 'dxa' }),
    ),
  );

function lookAttrs(look: Record<string, boolean>): Record<string, AttrValue> {
  const on = (name: string) => (look[name] ? 1 : 0);
  // The old hex form Word 2007 reads: first row 0x20, last 0x40, first column 0x80, last 0x100, no banding 0x200 and 0x400.
  const bits =
    (look.firstRow ? 0x20 : 0) |
    (look.lastRow ? 0x40 : 0) |
    (look.firstColumn ? 0x80 : 0) |
    (look.lastColumn ? 0x100 : 0) |
    (look.bandedRows ? 0 : 0x200) |
    (look.bandedColumns ? 0 : 0x400);
  return {
    'w:val': bits.toString(16).padStart(4, '0').toUpperCase(),
    'w:firstRow': on('firstRow'),
    'w:lastRow': on('lastRow'),
    'w:firstColumn': on('firstColumn'),
    'w:lastColumn': on('lastColumn'),
    'w:noHBand': look.bandedRows ? 0 : 1,
    'w:noVBand': look.bandedColumns ? 0 : 1,
  };
}

function tableProperties(attrs: TableAttrs, context: WriteContext): string {
  const theme = context.attrs.theme;
  return el(
    'w:tblPr',
    {},
    attrs.style && val('w:tblStyle', attrs.style),
    attrs.width
      ? el('w:tblW', { 'w:w': twips(attrs.width), 'w:type': 'dxa' })
      : el('w:tblW', { 'w:w': 0, 'w:type': 'auto' }),
    attrs.align !== 'left' && val('w:jc', attrs.align),
    attrs.indent ? el('w:tblInd', { 'w:w': twips(attrs.indent), 'w:type': 'dxa' }) : null,
    tableBorders('w:tblBorders', attrs.borders, theme),
    el('w:tblLayout', { 'w:type': attrs.layout === 'autofit' ? 'autofit' : 'fixed' }),
    margins('w:tblCellMar', attrs.cellMargins),
    el('w:tblLook', lookAttrs(attrs.look)),
  );
}

function rowProperties(row: PMNode): Markup {
  const { header, height, heightRule, cantSplit } = row.attrs as {
    header: boolean;
    height: number | null;
    heightRule: string;
    cantSplit: boolean;
  };
  const body = [
    cantSplit && el('w:cantSplit'),
    !!height && el('w:trHeight', { 'w:val': twips(height), 'w:hRule': heightRule }),
    header && el('w:tblHeader'),
  ];
  return body.some(Boolean) && el('w:trPr', {}, ...body);
}

function cellProperties(
  cell: PMNode,
  width: number,
  merge: 'restart' | 'continue' | null,
  context: WriteContext,
): string {
  const attrs = cell.attrs as {
    colspan: number;
    background: string | null;
    valign: string | null;
    borders: TableBorders | null;
    direction: string | null;
  };
  const theme = context.attrs.theme;
  return el(
    'w:tcPr',
    {},
    el('w:tcW', { 'w:w': width, 'w:type': 'dxa' }),
    attrs.colspan > 1 && val('w:gridSpan', attrs.colspan),
    merge && val('w:vMerge', merge),
    tableBorders('w:tcBorders', attrs.borders, theme),
    shading(attrs.background ?? undefined, theme),
    attrs.direction && attrs.direction !== 'lrTb' && val('w:textDirection', attrs.direction),
    attrs.valign && attrs.valign !== 'top' && val('w:vAlign', attrs.valign),
  );
}

/** A cell's blocks; Word insists a cell ends with a paragraph, even after a table. */
function cellContent(cell: PMNode, context: WriteContext): string {
  const body = context.blocks(cell.content, context);
  return cell.lastChild?.type === schema.nodes.paragraph ? body : `${body}<w:p/>`;
}

export function table(node: PMNode, context: WriteContext): string {
  const attrs = node.attrs as TableAttrs;
  const map = TableMap.get(node);
  const { page } = context.attrs;
  const grid = gridColumns(node, map, page.width - page.margins.left - page.margins.right);
  const spanWidth = (left: number, right: number) =>
    grid.slice(left, right).reduce((sum, width) => sum + width, 0);

  const rows: string[] = [];
  node.forEach((row, _offset, r) => {
    const cells: string[] = [];
    for (let column = 0; column < map.width;) {
      const pos = map.map[r * map.width + column];
      const cell = pos === undefined ? null : node.nodeAt(pos);
      if (pos === undefined || !cell) {
        column++;
        continue;
      }
      const rect = map.findCell(pos);
      const width = spanWidth(rect.left, rect.right);
      const spansRows = rect.bottom - rect.top > 1;
      if (rect.top < r)
        // Carried down from the row above: an empty cell continuing its merge.
        cells.push(`<w:tc>${cellProperties(cell, width, 'continue', context)}<w:p/></w:tc>`);
      else
        cells.push(
          `<w:tc>${cellProperties(cell, width, spansRows ? 'restart' : null, context)}${cellContent(cell, context)}</w:tc>`,
        );
      column = rect.right;
    }
    rows.push(el('w:tr', {}, rowProperties(row), cells));
  });

  return el(
    'w:tbl',
    {},
    tableProperties(attrs, context),
    el(
      'w:tblGrid',
      {},
      grid.map((width) => el('w:gridCol', { 'w:w': width })),
    ),
    rows,
  );
}
