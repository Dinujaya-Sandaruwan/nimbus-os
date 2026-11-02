/** Rows, columns, merges and borders: changes to a table that keep its grid square. */
import { emptyText } from '../../shared/model/defaults';
import type { LineStyle, Para, TableCell, TableElement, TableRow } from '../../shared/model/types';

export interface CellArea {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

const blank = (like?: TableCell): TableCell => {
  const first = like?.text.paras[0];
  const align = first?.align;
  return {
    text: {
      ...emptyText(),
      ...(like?.text.body ? { body: like.text.body } : {}),
      paras: [{ runs: [], ...(align ? { align } : {}) }],
    },
    ...(like?.fill ? { fill: like.fill } : {}),
    ...(like?.anchor ? { anchor: like.anchor } : {}),
    ...(like?.borders ? { borders: like.borders } : {}),
  };
};

function cleared(cell: TableCell): TableCell {
  const { gridSpan: _g, rowSpan: _r, hMerge: _h, vMerge: _v, ...rest } = cell;
  return rest;
}

const heightOf = (rows: readonly TableRow[]) => rows.reduce((sum, row) => sum + row.h, 0);
const widthOf = (cols: readonly number[]) => cols.reduce((sum, col) => sum + col, 0);

/** Adds a row before `at`. A row going through a merged cell makes that cell one taller. */
export function insertRow(table: TableElement, at: number): TableElement {
  const like = table.rows[Math.min(at, table.rows.length - 1)] ?? table.rows[0];
  if (!like) return table;
  const above = table.rows[at - 1];
  const below = table.rows[at];
  const cells = like.cells.map((_, c) => {
    const inMerge = !!below?.cells[c]?.vMerge && !!above;
    const source = (at === table.rows.length ? above : below)?.cells[c];
    const cell = blank(source);
    if (inMerge) cell.vMerge = true;
    if (source?.hMerge) cell.hMerge = true;
    if (source?.gridSpan && source.gridSpan > 1) cell.gridSpan = source.gridSpan;
    return cell;
  });
  const row: TableRow = { h: like.h, cells };
  const rows = structuredRows([...table.rows.slice(0, at), row, ...table.rows.slice(at)]);
  // Whichever cell starts a merge the new row went through grows by one.
  like.cells.forEach((_, c) => {
    if (!cells[c]?.vMerge) return;
    for (let r = at - 1; r >= 0; r -= 1) {
      const origin = rows[r]?.cells[c];
      if (origin && !origin.vMerge) {
        origin.rowSpan = (origin.rowSpan ?? 1) + 1;
        break;
      }
    }
  });
  return { ...table, rows, h: heightOf(rows) };
}

/** Rows come out of the helpers above sharing cells: this gives each change its own. */
function structuredRows(rows: TableRow[]): TableRow[] {
  return rows.map((row) => ({ ...row, cells: row.cells.map((cell) => ({ ...cell })) }));
}

/** Adds a column before `at`, keeping the table on the slide by narrowing the others. */
export function insertColumn(table: TableElement, at: number, slideWidth: number): TableElement {
  const like = Math.min(at, table.cols.length - 1);
  const width = table.cols[like] ?? 100;
  const rows = structuredRows(table.rows).map((row) => {
    const cells = row.cells;
    const left = cells[at - 1];
    const right = cells[at];
    const source = at === cells.length ? left : right;
    const cell = blank(source);
    if (right?.hMerge && left) cell.hMerge = true;
    if (source?.vMerge) cell.vMerge = true;
    if (source?.rowSpan && source.rowSpan > 1) cell.rowSpan = source.rowSpan;
    if (cell.hMerge) {
      for (let c = at - 1; c >= 0; c -= 1) {
        const origin = cells[c];
        if (origin && !origin.hMerge) {
          origin.gridSpan = (origin.gridSpan ?? 1) + 1;
          break;
        }
      }
    }
    return { ...row, cells: [...cells.slice(0, at), cell, ...cells.slice(at)] };
  });
  let cols = [...table.cols.slice(0, at), width, ...table.cols.slice(at)];
  const room = slideWidth - table.x;
  if (widthOf(cols) > room) {
    const scale = Math.max(table.w, room) / widthOf(cols);
    cols = cols.map((col) => col * scale);
  }
  return { ...table, rows, cols, w: widthOf(cols) };
}

/** Takes out the spans of every merge that touches the area. */
function unmergeTouching(table: TableElement, area: CellArea): TableElement {
  const rows = structuredRows(table.rows);
  rows.forEach((row, r) =>
    row.cells.forEach((cell, c) => {
      const spanR = cell.rowSpan ?? 1;
      const spanC = cell.gridSpan ?? 1;
      if (cell.hMerge || cell.vMerge || (spanR === 1 && spanC === 1)) return;
      const touches =
        r <= area.r1 && r + spanR - 1 >= area.r0 && c <= area.c1 && c + spanC - 1 >= area.c0;
      if (!touches) return;
      for (let y = r; y < r + spanR; y += 1) {
        for (let x = c; x < c + spanC; x += 1) {
          const each = rows[y]?.cells[x];
          const line = rows[y];
          if (each && line) line.cells[x] = cleared(each);
        }
      }
    }),
  );
  return { ...table, rows };
}

export function deleteRows(table: TableElement, r0: number, r1: number): TableElement | null {
  if (r0 <= 0 && r1 >= table.rows.length - 1) return null;
  const open = unmergeTouching(table, { r0, r1, c0: 0, c1: table.cols.length - 1 });
  const rows = open.rows.filter((_, r) => r < r0 || r > r1);
  return { ...open, rows, h: heightOf(rows) };
}

export function deleteColumns(table: TableElement, c0: number, c1: number): TableElement | null {
  if (c0 <= 0 && c1 >= table.cols.length - 1) return null;
  const open = unmergeTouching(table, { r0: 0, r1: table.rows.length - 1, c0, c1 });
  const cols = open.cols.filter((_, c) => c < c0 || c > c1);
  const rows = open.rows.map((row) => ({
    ...row,
    cells: row.cells.filter((_, c) => c < c0 || c > c1),
  }));
  return { ...open, cols, rows, w: widthOf(cols) };
}

const isEmptyPara = (para: Para) => para.runs.every((run) => !run.text);

/** Merges the area's cells into its first one, keeping everything typed in them. */
export function mergeCells(table: TableElement, area: CellArea): TableElement {
  if (area.r0 === area.r1 && area.c0 === area.c1) return table;
  const open = unmergeTouching(table, area);
  const rows = open.rows;
  const paras: Para[] = [];
  for (let r = area.r0; r <= area.r1; r += 1) {
    for (let c = area.c0; c <= area.c1; c += 1) {
      const cell = rows[r]?.cells[c];
      if (cell) paras.push(...cell.text.paras.filter((para) => !isEmptyPara(para)));
    }
  }
  for (let r = area.r0; r <= area.r1; r += 1) {
    const row = rows[r];
    if (!row) continue;
    for (let c = area.c0; c <= area.c1; c += 1) {
      const cell = row.cells[c];
      if (!cell) continue;
      if (r === area.r0 && c === area.c0) {
        const spanC = area.c1 - area.c0 + 1;
        const spanR = area.r1 - area.r0 + 1;
        row.cells[c] = {
          ...cell,
          text: { ...cell.text, paras: paras.length ? paras : cell.text.paras },
          ...(spanC > 1 ? { gridSpan: spanC } : {}),
          ...(spanR > 1 ? { rowSpan: spanR } : {}),
        };
      } else {
        row.cells[c] = {
          ...blank(cell),
          ...(c > area.c0 ? { hMerge: true } : {}),
          ...(r > area.r0 ? { vMerge: true } : {}),
        };
      }
    }
  }
  return { ...open, rows };
}

export function splitCells(table: TableElement, area: CellArea): TableElement {
  return unmergeTouching(table, area);
}

export type BorderKind = 'all' | 'none' | 'outside' | 'inside';

/** Sets the borders of the area's cells. `line` undefined clears them. */
export function setBorders(
  table: TableElement,
  area: CellArea,
  kind: BorderKind,
  line: LineStyle,
): TableElement {
  const off: LineStyle = { fill: { type: 'none' } };
  const rows = table.rows.map((row, r) => ({
    ...row,
    cells: row.cells.map((cell, c) => {
      if (r < area.r0 || r > area.r1 || c < area.c0 || c > area.c1) return cell;
      const edge = { l: c === area.c0, r: c === area.c1, t: r === area.r0, b: r === area.r1 };
      const side = (which: keyof typeof edge) => {
        if (kind === 'all') return line;
        if (kind === 'none') return off;
        const wanted = kind === 'outside' ? edge[which] : !edge[which];
        return wanted ? line : (cell.borders?.[which] ?? off);
      };
      return { ...cell, borders: { l: side('l'), r: side('r'), t: side('t'), b: side('b') } };
    }),
  }));
  return { ...table, rows };
}

/** Makes columns or rows of the area one size, as Distribute does. */
export function distributeColumns(table: TableElement): TableElement {
  const each = table.w / table.cols.length;
  return { ...table, cols: table.cols.map(() => each) };
}

export function distributeRows(table: TableElement): TableElement {
  const each = table.h / table.rows.length;
  return { ...table, rows: table.rows.map((row) => ({ ...row, h: each })) };
}
