import type { HTMLAttributes, PointerEvent as ReactPointerEvent } from 'react';

import type { CellRef } from '../../shared/model/address';
import { startEdit } from '../../shared/store/editing';
import { useSheetsStore } from '../../shared/store/store';

import { finishEdit, gridKeyDown, type OnProblem } from './keys';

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
    onCellPointerDown: (_cell, event) => {
      if (!store.getState().edit) return null;
      if (!finishEdit(store, null, { onProblem })) event.preventDefault();
      return null;
    },
  };
}
