import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection, type Command, type EditorState } from 'prosemirror-state';
import {
  CellSelection,
  isInTable,
  selectedRect,
  type TableMap,
  type Rect,
  type TableRect,
} from 'prosemirror-tables';

import { setPara } from '../../shared/editor/paragraph';
import { roomAt } from '../../shared/editor/room';
import { schema } from '../../shared/model/schema';
import type { Border, TableBorders } from '../../shared/model/types';
import { PX_PER_PT } from '../../shared/model/units';

/**
 * What Table Design and Table Layout do to the table with the cursor or to
 * the cells selected in it. Column widths are the pixels prosemirror-tables
 * keeps; everything else is in points, as Word has it.
 */

export type TableAttrs = Record<string, unknown>;
export type TableLook = Record<
  'firstRow' | 'lastRow' | 'firstColumn' | 'lastColumn' | 'bandedRows' | 'bandedColumns',
  boolean
>;

/** The table around the selection, and where it starts in the document. */
export function tableAt(state: EditorState): { node: PMNode; pos: number } | null {
  if (!isInTable(state)) return null;
  const { table, tableStart } = selectedRect(state);
  return { node: table, pos: tableStart - 1 };
}

/** The cell under the cursor or at the selection's anchor. */
export function cellAt(state: EditorState): PMNode | null {
  if (!isInTable(state)) return null;
  const rect = selectedRect(state);
  const pos = rect.map.map[rect.top * rect.map.width + rect.left];
  return pos === undefined ? null : rect.table.nodeAt(pos);
}

/** Changes the table's own attributes. */
export function setTableAttrs(patch: TableAttrs): Command {
  return (state, dispatch) => {
    const found = tableAt(state);
    if (!found) return false;
    dispatch?.(state.tr.setNodeMarkup(found.pos, null, { ...found.node.attrs, ...patch }));
    return true;
  };
}

/** Each cell the selection covers once, with where it starts in the table. */
function selectedCells(rect: TableRect): number[] {
  return [...new Set(rect.map.cellsInRect(rect))];
}

/** Changes an attribute of every cell selected. */
export function setCells(patch: TableAttrs): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    const rect = selectedRect(state);
    if (dispatch) {
      const { tr } = state;
      for (const pos of selectedCells(rect)) {
        const cell = rect.table.nodeAt(pos);
        if (cell) tr.setNodeMarkup(rect.tableStart + pos, null, { ...cell.attrs, ...patch });
      }
      dispatch(tr);
    }
    return true;
  };
}

export type VerticalAlign = 'top' | 'center' | 'bottom';
export type HorizontalAlign = 'left' | 'center' | 'right';

/** Table Layout's nine alignment buttons: the cell's vertical, its paragraphs' horizontal. */
export function alignCells(vertical: VerticalAlign, horizontal: HorizontalAlign): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (dispatch) {
      const { tr } = state;
      const rect = selectedRect(state);
      for (const pos of selectedCells(rect)) {
        const cell = rect.table.nodeAt(pos);
        if (cell) {
          tr.setNodeMarkup(rect.tableStart + pos, null, {
            ...cell.attrs,
            valign: vertical === 'top' ? null : vertical,
          });
        }
      }
      // Node attributes don't move positions, so the paragraphs' steps still apply.
      setPara({ align: horizontal })(state, (made) => {
        for (const step of made.steps) tr.step(step);
      });
      dispatch(tr);
    }
    return true;
  };
}

export type BorderKind =
  | 'all'
  | 'outside'
  | 'inside'
  | 'none'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'insideH'
  | 'insideV';

type Side = 'top' | 'bottom' | 'left' | 'right';

const NO_LINE: Border = { style: 'none', width: 0, color: 'auto', space: 0 };

/** Which of a cell's sides a border command draws, given where the cell sits in the selection. */
function sidesFor(kind: BorderKind, cell: Rect, area: Rect): Side[] {
  const edge = {
    top: cell.top === area.top,
    bottom: cell.bottom === area.bottom,
    left: cell.left === area.left,
    right: cell.right === area.right,
  };
  const outer = (['top', 'bottom', 'left', 'right'] as const).filter((side) => edge[side]);
  const inner = (['top', 'bottom', 'left', 'right'] as const).filter((side) => !edge[side]);
  switch (kind) {
    case 'all':
    case 'none':
      return ['top', 'bottom', 'left', 'right'];
    case 'outside':
      return outer;
    case 'inside':
      return inner;
    case 'insideH':
      return inner.filter((side) => side === 'top' || side === 'bottom');
    case 'insideV':
      return inner.filter((side) => side === 'left' || side === 'right');
    default:
      return edge[kind] ? [kind] : [];
  }
}

const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

/**
 * Draws or clears borders on the selected cells, as Word's Borders menu does.
 * A cell's edge is shared with its neighbour, so the neighbour's side is
 * set too: otherwise the neighbour's line would still show.
 */
export function applyBorders(kind: BorderKind, line: Border): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (!dispatch) return true;
    const rect = selectedRect(state);
    const { map, table, tableStart } = rect;
    const drawn = kind === 'none' ? NO_LINE : line;
    const changes = new Map<number, TableBorders>();
    const change = (pos: number, side: Side) => {
      const cell = table.nodeAt(pos);
      if (!cell) return;
      const current = changes.get(pos) ?? (cell.attrs.borders as TableBorders | null) ?? {};
      changes.set(pos, { ...current, [side]: drawn });
    };
    for (const pos of selectedCells(rect)) {
      const cell = map.findCell(pos);
      for (const side of sidesFor(kind, cell, rect)) {
        change(pos, side);
        for (const neighbour of neighbours(map, cell, side)) change(neighbour, OPPOSITE[side]);
      }
    }
    const { tr } = state;
    for (const [pos, borders] of changes) {
      const cell = table.nodeAt(pos);
      if (cell) tr.setNodeMarkup(tableStart + pos, null, { ...cell.attrs, borders });
    }
    dispatch(tr);
    return true;
  };
}

/** The cells across one side of a cell. */
function neighbours(map: TableMap, cell: Rect, side: Side): number[] {
  const at = (row: number, column: number) => map.map[row * map.width + column];
  const found: (number | undefined)[] = [];
  if (side === 'top' && cell.top > 0)
    for (let c = cell.left; c < cell.right; c += 1) found.push(at(cell.top - 1, c));
  if (side === 'bottom' && cell.bottom < map.height)
    for (let c = cell.left; c < cell.right; c += 1) found.push(at(cell.bottom, c));
  if (side === 'left' && cell.left > 0)
    for (let r = cell.top; r < cell.bottom; r += 1) found.push(at(r, cell.left - 1));
  if (side === 'right' && cell.right < map.width)
    for (let r = cell.top; r < cell.bottom; r += 1) found.push(at(r, cell.right));
  return [...new Set(found.filter((pos) => pos !== undefined))];
}

/** Marks rows from the table's first through the selected ones as repeating, or none. */
export const repeatsHeader = (state: EditorState): boolean => {
  const found = tableAt(state);
  return found?.node.firstChild?.attrs.header === true;
};

export function toggleHeaderRows(): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (dispatch) {
      const rect = selectedRect(state);
      const on = !repeatsHeader(state);
      const { tr } = state;
      let pos = rect.tableStart;
      rect.table.forEach((row, _offset, index) => {
        const header = on && index < rect.bottom;
        tr.setNodeMarkup(pos, null, { ...row.attrs, header });
        pos += row.nodeSize;
      });
      dispatch(tr);
    }
    return true;
  };
}

/** Sets the height of the rows selected, in points, or clears it. */
export function setRowHeight(height: number | null, rule?: 'atLeast' | 'exact'): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (dispatch) {
      const rect = selectedRect(state);
      const { tr } = state;
      let pos = rect.tableStart;
      rect.table.forEach((row, _offset, index) => {
        if (index >= rect.top && index < rect.bottom) {
          tr.setNodeMarkup(pos, null, {
            ...row.attrs,
            height,
            heightRule: (rule ?? row.attrs.heightRule) as string,
          });
        }
        pos += row.nodeSize;
      });
      dispatch(tr);
    }
    return true;
  };
}

/** Sets every column's width, in pixels, from a list as long as the table is wide. */
function withColumns(rect: TableRect, widths: (number | null)[], state: EditorState) {
  const { tr } = state;
  const done = new Set<number>();
  const { map, table, tableStart } = rect;
  map.map.forEach((pos) => {
    if (done.has(pos)) return;
    done.add(pos);
    const cell = table.nodeAt(pos);
    if (!cell) return;
    const box = map.findCell(pos);
    const colwidth = widths.slice(box.left, box.right);
    tr.setNodeMarkup(tableStart + pos, null, {
      ...cell.attrs,
      colwidth: colwidth.every((width) => width !== null) ? colwidth : null,
    });
  });
  return tr;
}

/** Each column's width in pixels: as kept in its cells, else `fallback`. */
export function columnWidths(rect: TableRect, fallback: number | null): (number | null)[] {
  const { map, table } = rect;
  const widths: (number | null)[] = Array.from({ length: map.width }, () => null);
  map.map.forEach((pos, index) => {
    const column = index % map.width;
    if (widths[column] !== null) return;
    const cell = table.nodeAt(pos);
    const kept = cell?.attrs.colwidth as (number | null)[] | null | undefined;
    const box = map.findCell(pos);
    const width = kept?.[column - box.left];
    if (width) widths[column] = width;
  });
  return widths.map((width) => width ?? fallback);
}

/** The width a table's columns would share across the room at its place. */
const fairShare = (state: EditorState, columns: number): number | null => {
  const room = roomAt(state);
  return room === null ? null : Math.max(1, Math.floor(room / columns));
};

/** Sets the selected columns' width in points. */
export function setColumnWidth(points: number): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (dispatch) {
      const rect = selectedRect(state);
      const widths = columnWidths(rect, fairShare(state, rect.map.width));
      const width = Math.round(points * PX_PER_PT);
      for (let column = rect.left; column < rect.right; column += 1) widths[column] = width;
      const tr = withColumns(rect, widths, state);
      const found = rect.table.attrs;
      dispatch(tr.setNodeMarkup(rect.tableStart - 1, null, { ...found, layout: 'fixed' }));
    }
    return true;
  };
}

/** Evens out the selected columns, or all of them with the cursor in one cell. */
export function distributeColumns(): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (dispatch) {
      const rect = selectedRect(state);
      const widths = columnWidths(rect, fairShare(state, rect.map.width));
      const multiple = rect.right - rect.left > 1;
      const left = multiple ? rect.left : 0;
      const right = multiple ? rect.right : rect.map.width;
      const chosen = widths.slice(left, right);
      if (chosen.every((width) => width !== null)) {
        const total = chosen.reduce<number>((sum, width) => sum + width, 0);
        const each = Math.round(total / chosen.length);
        for (let column = left; column < right; column += 1) widths[column] = each;
        dispatch(withColumns(rect, widths, state));
      }
    }
    return true;
  };
}

/** Evens out the rows selected, or all of them, at `height` points. */
export function distributeRows(heightOf: (row: number) => number): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (dispatch) {
      const rect = selectedRect(state);
      const multiple = rect.bottom - rect.top > 1;
      const top = multiple ? rect.top : 0;
      const bottom = multiple ? rect.bottom : rect.map.height;
      let tallest = 0;
      for (let row = top; row < bottom; row += 1) tallest = Math.max(tallest, heightOf(row));
      const { tr } = state;
      let pos = rect.tableStart;
      rect.table.forEach((row, _offset, index) => {
        if (index >= top && index < bottom) {
          tr.setNodeMarkup(pos, null, { ...row.attrs, height: tallest, heightRule: 'atLeast' });
        }
        pos += row.nodeSize;
      });
      dispatch(tr);
    }
    return true;
  };
}

export type AutoFit = 'contents' | 'window' | 'fixed';

/** Table Layout ▸ AutoFit, as Word offers it. */
export function autoFit(kind: AutoFit, measured: number[] = []): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (dispatch) {
      const rect = selectedRect(state);
      const count = rect.map.width;
      const tablePos = rect.tableStart - 1;
      const attrs = rect.table.attrs;
      if (kind === 'contents') {
        const widths = Array.from({ length: count }, () => null);
        const tr = withColumns(rect, widths, state);
        dispatch(tr.setNodeMarkup(tablePos, null, { ...attrs, layout: 'autofit', width: null }));
        return true;
      }
      const room = roomAt(state);
      const kept = columnWidths(rect, null);
      const current = kept.map((width, at) => width ?? measured[at] ?? null);
      const known = current.every((width) => width !== null);
      const total = known ? current.reduce<number>((sum, width) => sum + width, 0) : 0;
      const scale = kind === 'window' && room !== null && total > 0 ? room / total : 1;
      const widths = current.map((width) =>
        width === null
          ? fairShare(state, count)
          : Math.max(1, Math.floor(width * scale)),
      );
      const tr = withColumns(rect, kind === 'window' && !known ? fairWidths(state, count) : widths, state);
      dispatch(tr.setNodeMarkup(tablePos, null, { ...attrs, layout: 'fixed', width: null }));
    }
    return true;
  };
}

const fairWidths = (state: EditorState, columns: number) =>
  Array.from({ length: columns }, () => fairShare(state, columns));

export type TablePart = 'cell' | 'row' | 'column' | 'table';

/** Table Layout ▸ Select, and the right-click menu's. */
export function selectPart(part: TablePart): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    if (dispatch) {
      const rect = selectedRect(state);
      const { map, tableStart } = rect;
      const cellAt = (row: number, column: number) => map.map[row * map.width + column] ?? 0;
      const $at = (row: number, column: number) =>
        state.doc.resolve(tableStart + cellAt(row, column));
      const selection =
        part === 'cell'
          ? new CellSelection($at(rect.top, rect.left), $at(rect.bottom - 1, rect.right - 1))
          : part === 'row'
            ? CellSelection.rowSelection($at(rect.top, 0), $at(rect.bottom - 1, 0))
            : part === 'column'
              ? CellSelection.colSelection($at(0, rect.left), $at(0, rect.right - 1))
              : new CellSelection($at(0, 0), $at(map.height - 1, map.width - 1));
      dispatch(state.tr.setSelection(selection));
    }
    return true;
  };
}

/** Table Layout ▸ Split Table: the rows from the cursor's on become a table of their own. */
export function splitTable(): Command {
  return (state, dispatch) => {
    if (!isInTable(state)) return false;
    const rect = selectedRect(state);
    if (rect.top === 0) return false;
    if (dispatch) {
      const rows: PMNode[] = [];
      const after: PMNode[] = [];
      rect.table.forEach((row, _offset, index) => (index < rect.top ? rows : after).push(row));
      const start = rect.tableStart - 1;
      const end = start + rect.table.nodeSize;
      const between = schema.nodes.paragraph.create({ style: 'Normal' });
      const first = rect.table.type.create(rect.table.attrs, rows);
      const second = rect.table.type.create(rect.table.attrs, after);
      const tr = state.tr.replaceWith(start, end, [first, between, second]);
      tr.setSelection(TextSelection.create(tr.doc, start + first.nodeSize + 1));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

export const TO_TEXT_SEPARATORS = { tabs: '\t', commas: ',' } as const;

/** Table Layout ▸ Convert to Text: a paragraph per row, the cells' text separated. */
export function tableToText(separator: string): Command {
  return (state, dispatch) => {
    const found = tableAt(state);
    if (!found) return false;
    if (dispatch) {
      const paragraphs: PMNode[] = [];
      found.node.forEach((row) => {
        const cells: string[] = [];
        row.forEach((cell) => {
          const lines: string[] = [];
          cell.descendants((node) => {
            if (!node.isTextblock) return true;
            lines.push(node.textContent);
            return false;
          });
          cells.push(lines.join(' '));
        });
        const text = cells.join(separator);
        paragraphs.push(
          schema.nodes.paragraph.create(
            { style: 'Normal' },
            text ? schema.text(text) : undefined,
          ),
        );
      });
      const tr = state.tr.replaceWith(found.pos, found.pos + found.node.nodeSize, paragraphs);
      tr.setSelection(TextSelection.create(tr.doc, found.pos + 1));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}
