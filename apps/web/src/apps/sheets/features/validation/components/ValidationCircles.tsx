import type { PaneGeometry } from '../../../shared/grid/contracts';
import { cellRange } from '../../../shared/model/address';
import { useSheets, useSheetsStore } from '../../../shared/store/store';
import { useCircled } from '../circles';
import { validationContext } from '../entryCheck';
import { invalidCells } from '../logic/check';

/** How far a circle reaches past its cell, in pixels at 100%. */
const MARGIN = 3;

/** Circle Invalid Data's red ovals, over the invalid cells this pane shows. */
export function ValidationCircles({ pane }: { pane: PaneGeometry }) {
  const store = useSheetsStore();
  const on = useCircled(store, pane.sheet.id);
  // Circles follow the cells' values, which change with each revision.
  useSheets((state) => state.revision);
  if (!on) return null;
  const { rows, cols } = pane;
  const shown = invalidCells(pane.sheet, validationContext(store, pane.sheet.id)).filter(
    ({ row, col }) =>
      row >= rows.first &&
      row <= rows.last &&
      col >= cols.first &&
      col <= cols.last &&
      !pane.sheet.hiddenRows.has(row) &&
      !pane.sheet.hiddenCols.has(col),
  );
  const margin = MARGIN * pane.scale;
  return (
    <>
      {shown.map(({ row, col }) => {
        const rect = pane.rect(cellRange(row, col));
        return (
          <div
            key={`${String(row)},${String(col)}`}
            data-circle={`${String(row)},${String(col)}`}
            style={{
              position: 'absolute',
              left: rect.left - margin,
              top: rect.top - margin,
              width: rect.width + 2 * margin,
              height: rect.height + 2 * margin,
              border: `${String(Math.max(1, 2 * pane.scale))}px solid #ff0000`,
              borderRadius: '50%',
              boxSizing: 'border-box',
              pointerEvents: 'none',
            }}
          />
        );
      })}
    </>
  );
}
