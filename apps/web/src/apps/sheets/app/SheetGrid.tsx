import { CellEditor } from '../features/editing/CellEditor';
import { useEditingGrid } from '../features/editing/useEditingGrid';
import { Grid } from '../features/grid/Grid';

/** The grid, with what the features add to it: the cell editor and its keys. */
export function SheetGrid() {
  const editing = useEditingGrid();
  return (
    <Grid cellProps={editing.cellProps} onCellPointerDown={editing.onCellPointerDown}>
      {(geometry) => <CellEditor geometry={geometry} />}
    </Grid>
  );
}
