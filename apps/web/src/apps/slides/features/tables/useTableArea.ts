/** Which table and cells the table tabs act on. */
import { useShallow } from 'zustand/react/shallow';

import type { TableElement } from '../../shared/model/types';
import type { Store } from '../../shared/store/ops';
import { selectedElements, useSlides, type SlidesState } from '../../shared/store/store';

import type { CellArea } from './tableOps';

export function tableOf(state: SlidesState): TableElement | null {
  const [only, more] = selectedElements(state);
  return only?.kind === 'table' && !more ? only : null;
}

/** The cells dragged over, or where the caret is, or else the whole table. */
export function areaOf(state: SlidesState, table: TableElement): CellArea {
  const range = state.cellRange;
  if (range?.id === table.id) {
    return {
      r0: Math.min(range.from[0], range.to[0]),
      c0: Math.min(range.from[1], range.to[1]),
      r1: Math.max(range.from[0], range.to[0]),
      c1: Math.max(range.from[1], range.to[1]),
    };
  }
  const cell = state.editing?.id === table.id ? state.editing.cell : undefined;
  if (cell) return { r0: cell[0], c0: cell[1], r1: cell[0], c1: cell[1] };
  return { r0: 0, c0: 0, r1: table.rows.length - 1, c1: table.cols.length - 1 };
}

export function useTable(): TableElement | null {
  return useSlides(useShallow((state) => tableOf(state)));
}

/** Writes the selected table, ending any typing in it first. */
export function changeTable(
  store: Store,
  change: (table: TableElement, area: CellArea) => TableElement,
  label: string,
): void {
  const state = store.getState();
  const table = tableOf(state);
  if (!table) return;
  const area = areaOf(state, table);
  state.editor?.finish();
  const fresh = store.getState();
  fresh.updateElements(
    [table.id],
    (element) => (element.kind === 'table' ? change(element, area) : element),
    label,
  );
  store.setState({ cellRange: null, editing: null });
}
