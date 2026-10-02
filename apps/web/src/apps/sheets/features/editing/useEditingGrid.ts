import type { HTMLAttributes, PointerEvent as ReactPointerEvent } from 'react';

import { cellRange, type CellRef } from '../../shared/model/address';
import { finishEdit, type OnProblem } from '../../shared/store/editKeys';
import { startEdit } from '../../shared/store/editing';
import { pointAt, pointSpot, pointTo } from '../../shared/store/pointing';
import { useSheetsStore } from '../../shared/store/store';

import { gridKeyDown } from './keys';

/** A drag the grid hands over, in the shape features/grid's CellDrag has. */
export interface EditDrag {
  move: (cell: CellRef) => void;
  end?: () => void;
}

export interface EditingGrid {
  /** Typing, F2, Delete and double-clicks on the cells. */
  cellProps: HTMLAttributes<HTMLDivElement>;
  /** A press on the cells while editing, which puts the edit in its cell first. */
  onCellPointerDown: (cell: CellRef, event: ReactPointerEvent<HTMLDivElement>) => EditDrag | null;
}

/** What editing adds to the grid; the app passes it on to Grid. */
export function useEditingGrid(onProblem?: OnProblem): EditingGrid {
  const store = useSheetsStore();
  return {
    cellProps: {
      onKeyDown: (event) => {
        if (gridKeyDown(store, event)) event.preventDefault();
      },
      onDoubleClick: () => {
        if (!store.getState().edit) startEdit(store, { mode: 'edit' });
      },
    },
    onCellPointerDown: (cell, event) => {
      const { edit } = store.getState();
      if (!edit) return null;
      if (event.button === 0 && pointSpot(edit)) {
        const pointing = edit.pointing;
        const add = (event.ctrlKey || event.metaKey) && !event.shiftKey;
        const extend = event.shiftKey && pointing?.sheetId === store.getState().activeSheet;
        const anchor = extend ? pointing.anchor : cell;
        pointAt(store, cellRange(anchor.row, anchor.col), anchor, { add });
        const drag: EditDrag = { move: (to) => pointTo(store, to) };
        drag.move(cell);
        return drag;
      }
      if (!finishEdit(store, null, { onProblem })) event.preventDefault();
      return null;
    },
  };
}
