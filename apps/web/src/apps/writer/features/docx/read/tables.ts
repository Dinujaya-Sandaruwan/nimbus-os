import type { Node as PMNode } from 'prosemirror-model';

import { schema } from '../../../shared/model/schema';
import { twipsToPt } from '../../../shared/model/units';
import type { CellMargins } from '../write/tables';
import { attr, childVal, isName, kid, kids, numAttr } from '../xml';

import type { ReadContext } from './context';
import { readShading, readTableBorders } from './properties';

/**
 * `w:tbl` as a table: the grid's widths become each cell's column widths,
 * a cell spanning grid columns spans that many, and a vertical merge
 * becomes the first cell's row span, the cells continuing it dropped.
 */

const TWIPS_PER_PX = 15;

/** A width in twips, when it's given in twips rather than a percentage or left automatic. */
function dxa(node: Element | undefined): number | null {
  const type = attr(node, 'w:type') ?? 'dxa';
  const width = numAttr(node, 'w:w');
  return type === 'dxa' && width ? twipsToPt(width) : null;
}

function readMargins(node: Element | undefined): CellMargins | null {
  if (!node) return null;
  const out: CellMargins = {};
  const alias = { left: 'start', right: 'end' } as Record<string, string>;
  for (const side of ['top', 'bottom', 'left', 'right'] as const) {
    const edge = kid(node, `w:${side}`) ?? kid(node, `w:${alias[side] ?? side}`);
    const width = numAttr(edge, 'w:w');
    if (edge && width !== undefined) out[side] = twipsToPt(width);
  }
  return Object.keys(out).length ? out : null;
}

const on = (node: Element, name: string) => {
  const value = attr(node, name);
  return value === '1' || value === 'true' || value === 'on';
};

/** Which of the table style's regions show, from the attributes or Word 2007's hex. */
function readLook(node: Element | undefined): Record<string, boolean> | undefined {
  if (!node) return undefined;
  if (attr(node, 'w:firstRow') !== null || attr(node, 'w:noHBand') !== null)
    return {
      firstRow: on(node, 'w:firstRow'),
      lastRow: on(node, 'w:lastRow'),
      firstColumn: on(node, 'w:firstColumn'),
      lastColumn: on(node, 'w:lastColumn'),
      bandedRows: !on(node, 'w:noHBand'),
      bandedColumns: !on(node, 'w:noVBand'),
    };
  const bits = parseInt(attr(node, 'w:val') ?? '', 16);
  if (!Number.isFinite(bits)) return undefined;
  return {
    firstRow: !!(bits & 0x20),
    lastRow: !!(bits & 0x40),
    firstColumn: !!(bits & 0x80),
    lastColumn: !!(bits & 0x100),
    bandedRows: !(bits & 0x200),
    bandedColumns: !(bits & 0x400),
  };
}

function tableAttrs(tblPr: Element | undefined): Record<string, unknown> {
  const jc = childVal(tblPr, 'w:jc');
  const attrs: Record<string, unknown> = {
    style: childVal(tblPr, 'w:tblStyle') ?? 'TableNormal',
    width: dxa(kid(tblPr, 'w:tblW')),
    align: jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : 'left',
    indent: dxa(kid(tblPr, 'w:tblInd')) ?? 0,
    borders: readTableBorders(kid(tblPr, 'w:tblBorders')) ?? null,
    cellMargins: readMargins(kid(tblPr, 'w:tblCellMar')),
    layout: attr(kid(tblPr, 'w:tblLayout'), 'w:type') === 'fixed' ? 'fixed' : 'autofit',
  };
  const look = readLook(kid(tblPr, 'w:tblLook'));
  if (look) attrs.look = look;
  return attrs;
}

function rowAttrs(trPr: Element | undefined): Record<string, unknown> {
  const height = kid(trPr, 'w:trHeight');
  const value = numAttr(height, 'w:val');
  const rule = attr(height, 'w:hRule');
  const flag = (name: string) => {
    const node = kid(trPr, name);
    return !!node && !['0', 'false', 'off'].includes(attr(node, 'w:val') ?? '');
  };
  return {
    header: flag('w:tblHeader'),
    height: value ? twipsToPt(value) : null,
    heightRule: rule === 'exact' ? 'exact' : 'atLeast',
    cantSplit: flag('w:cantSplit'),
  };
}

/** A cell's blocks, kept to what a cell holds: paragraphs and tables, ending with something. */
function cellContent(tc: Element, context: ReadContext): PMNode[] {
  const blocks = context
    .blocks(
      kids(tc).filter((node) => !isName(node, 'w:tcPr')),
      context,
    )
    .flatMap((node) =>
      // A text box in a cell gives up its frame and keeps its text.
      node.type === schema.nodes.text_box ? node.content.content : [node],
    )
    .filter((node) => node.type === schema.nodes.paragraph || node.type === schema.nodes.table);
  return blocks.length ? blocks : [schema.nodes.paragraph.create()];
}

interface Cell {
  attrs: Record<string, unknown>;
  content: PMNode[];
}

export function readTable(tbl: Element, context: ReadContext): PMNode {
  const grid = kids(kid(tbl, 'w:tblGrid'), 'w:gridCol').map((col) => numAttr(col, 'w:w') ?? 0);
  const widths = (column: number, span: number) => {
    const px = grid.slice(column, column + span).map((twips) => Math.round(twips / TWIPS_PER_PX));
    return px.length === span && px.every(Boolean) ? px : null;
  };

  const rows: { attrs: Record<string, unknown>; cells: Cell[] }[] = [];
  // The cell a vertical merge started in, by the grid column it starts in.
  const merging = new Map<number, Cell>();
  for (const tr of kids(tbl, 'w:tr')) {
    const trPr = kid(tr, 'w:trPr');
    let column = numAttr(kid(trPr, 'w:gridBefore'), 'w:val') ?? 0;
    const cells: Cell[] = [];
    // Cells above that this row's merges carry down.
    const carried: Cell[] = [];
    const tcs = kids(tr).flatMap((node) =>
      // Cells may sit in content controls or custom XML.
      isName(node, 'w:tc')
        ? [node]
        : isName(node, 'w:sdt')
          ? kids(kid(node, 'w:sdtContent'), 'w:tc')
          : isName(node, 'w:customXml')
            ? kids(node, 'w:tc')
            : [],
    );
    for (const tc of tcs) {
      const tcPr = kid(tc, 'w:tcPr');
      const span = Math.max(1, numAttr(kid(tcPr, 'w:gridSpan'), 'w:val') ?? 1);
      const vMerge = kid(tcPr, 'w:vMerge');
      const merge = vMerge ? (attr(vMerge, 'w:val') ?? 'continue') : null;
      const above = merging.get(column);
      if (merge === 'continue' && above) {
        above.attrs.rowspan = Number(above.attrs.rowspan) + 1;
        carried.push(above);
        column += span;
        continue;
      }
      const valign = childVal(tcPr, 'w:vAlign');
      const cell: Cell = {
        attrs: {
          colspan: span,
          rowspan: 1,
          colwidth: widths(column, span),
          background: readShading(kid(tcPr, 'w:shd')) ?? null,
          valign: valign === 'center' || valign === 'bottom' ? valign : null,
          borders: readTableBorders(kid(tcPr, 'w:tcBorders')) ?? null,
          direction: childVal(tcPr, 'w:textDirection'),
        },
        content: cellContent(tc, context),
      };
      for (let i = column; i < column + span; i++) merging.delete(i);
      if (merge === 'restart') merging.set(column, cell);
      cells.push(cell);
      column += span;
    }
    if (cells.length) rows.push({ attrs: rowAttrs(trPr), cells });
    else
      // A row of nothing but merges continued is no row to Writer: the cells above end sooner.
      for (const cell of carried) cell.attrs.rowspan = Number(cell.attrs.rowspan) - 1;
  }

  const { table, table_row, table_cell } = schema.nodes;
  return table.create(
    tableAttrs(kid(tbl, 'w:tblPr')),
    rows.map((row) =>
      table_row.create(
        row.attrs,
        row.cells.map((cell) => table_cell.create(cell.attrs, cell.content)),
      ),
    ),
  );
}
