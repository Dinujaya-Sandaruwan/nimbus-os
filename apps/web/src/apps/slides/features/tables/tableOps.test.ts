import { describe, expect, it } from 'vitest';

import { emptyText } from '../../shared/model/defaults';
import type { TableElement } from '../../shared/model/types';

import {
  deleteColumns,
  deleteRows,
  insertColumn,
  insertRow,
  mergeCells,
  setBorders,
  splitCells,
} from './tableOps';

function table(rows = 3, cols = 3): TableElement {
  return {
    id: 't',
    kind: 'table',
    name: 'Table',
    x: 10,
    y: 10,
    w: cols * 100,
    h: rows * 30,
    cols: Array.from({ length: cols }, () => 100),
    rows: Array.from({ length: rows }, (_, r) => ({
      h: 30,
      cells: Array.from({ length: cols }, (_, c) => ({
        text: { ...emptyText(), paras: [{ runs: [{ text: `${r},${c}` }] }] },
      })),
    })),
  };
}

const text = (t: TableElement, r: number, c: number) =>
  t.rows[r]?.cells[c]?.text.paras.map((para) => para.runs.map((run) => run.text).join(''));

describe('table rows and columns', () => {
  it('keeps the grid square and the size right when adding', () => {
    const more = insertColumn(insertRow(table(), 1), 1, 960);
    expect(more.rows).toHaveLength(4);
    expect(more.cols).toHaveLength(4);
    for (const row of more.rows) expect(row.cells).toHaveLength(4);
    expect(more.h).toBe(120);
    expect(more.w).toBe(400);
    expect(text(more, 2, 2)).toEqual(['1,1']);
  });

  it('keeps a table on the slide by narrowing columns', () => {
    const more = insertColumn(table(), 3, 310);
    expect(more.w).toBeLessThanOrEqual(310);
  });

  it('refuses to delete every row or column', () => {
    expect(deleteRows(table(), 0, 2)).toBeNull();
    expect(deleteColumns(table(), 0, 2)).toBeNull();
    const less = deleteRows(table(), 1, 1);
    expect(less?.rows).toHaveLength(2);
    expect(less?.h).toBe(60);
    expect(deleteColumns(table(), 2, 2)?.w).toBe(200);
  });
});

describe('merging cells', () => {
  const area = { r0: 0, c0: 0, r1: 1, c1: 1 };

  it('marks the merged cells as the file format wants and keeps their text', () => {
    const merged = mergeCells(table(), area);
    const origin = merged.rows[0]?.cells[0];
    expect(origin?.gridSpan).toBe(2);
    expect(origin?.rowSpan).toBe(2);
    expect(merged.rows[0]?.cells[1]?.hMerge).toBe(true);
    expect(merged.rows[1]?.cells[0]?.vMerge).toBe(true);
    expect(merged.rows[1]?.cells[1]?.hMerge).toBe(true);
    expect(merged.rows[1]?.cells[1]?.vMerge).toBe(true);
    expect(text(merged, 0, 0)).toEqual(['0,0', '0,1', '1,0', '1,1']);
  });

  it('comes apart again', () => {
    const split = splitCells(mergeCells(table(), area), { r0: 0, c0: 0, r1: 0, c1: 0 });
    for (const row of split.rows)
      for (const cell of row.cells) {
        expect(cell.gridSpan ?? 1).toBe(1);
        expect(cell.hMerge ?? false).toBe(false);
        expect(cell.vMerge ?? false).toBe(false);
      }
  });

  it('grows a merge when a row goes through it', () => {
    const grown = insertRow(mergeCells(table(), area), 1);
    expect(grown.rows[0]?.cells[0]?.rowSpan).toBe(3);
    expect(grown.rows[1]?.cells[0]?.vMerge).toBe(true);
    expect(grown.rows[2]?.cells[0]?.vMerge).toBe(true);
  });

  it('un-merges rather than leaves a broken merge when a row goes', () => {
    const less = deleteRows(mergeCells(table(), area), 0, 0);
    expect(less?.rows[0]?.cells[0]?.vMerge).toBeUndefined();
  });
});

describe('borders', () => {
  it('draws outside borders only on the edge of the area', () => {
    const line = { width: 1 };
    const out = setBorders(table(), { r0: 0, c0: 0, r1: 1, c1: 1 }, 'outside', line);
    expect(out.rows[0]?.cells[0]?.borders?.t).toEqual(line);
    expect(out.rows[0]?.cells[0]?.borders?.r?.fill).toEqual({ type: 'none' });
    expect(out.rows[2]?.cells[0]?.borders).toBeUndefined();
  });
});
