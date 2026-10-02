import { CellEditor } from '../features/editing/CellEditor';
import { RefOutlines } from '../features/editing/RefOutlines';
import { useEditingGrid } from '../features/editing/useEditingGrid';
import { Grid } from '../features/grid/Grid';
import type { GridOverlay } from '../shared/grid/contracts';

/** Drawn over the cells in every pane, in this order. */
const OVERLAYS: readonly GridOverlay[] = [RefOutlines];

/** The grid, with what the features add to it: the cell editor, its keys and its outlines. */
export function SheetGrid() {
  const editing = useEditingGrid();
  return (
    <Grid
      cellProps={editing.cellProps}
      onCellPointerDown={editing.onCellPointerDown}
      overlays={OVERLAYS}
    >
      {(geometry) => <CellEditor geometry={geometry} />}
    </Grid>
  );
}
