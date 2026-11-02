import type { ReactNode } from 'react';

import type { GridGeometry } from '../../../shared/grid/contracts';
import { outlineDepth } from '../../../shared/model/outline';
import { activeSheetOf, useSheets, useSheetsStore, type Sheets } from '../../../shared/store/store';
import { axisOf, outlineGroups, type Axis } from '../logic/group';
import { showOutlineLevel, toggleOutlineGroup } from '../outlineCommands';

import { OutlineBar, outlineBarSize } from './OutlineBar';

/** How thick the row bar (left) and column bar (top) of the active sheet are. */
function useBarSizes(): { left: number; top: number } {
  const size = (axis: Axis) => (state: Sheets) =>
    outlineBarSize(outlineDepth(activeSheetOf(state).outline, axis));
  return { left: useSheets(size('rows')), top: useSheets(size('cols')) };
}

/**
 * Room around the grid for the outline bars: as wide as the row outline
 * on the left and as tall as the column outline on top, none without one.
 */
export function OutlineFrame({ children }: { children: ReactNode }) {
  const { left, top } = useBarSizes();
  return (
    <div
      style={{
        display: 'flex',
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        paddingLeft: left,
        paddingTop: top,
        background: '#f3f3f3',
      }}
    >
      {children}
    </div>
  );
}

/**
 * The active sheet's outline bars, drawn into the room `OutlineFrame`
 * leaves: the row bar left of the row headers, the column bar above the
 * column letters, each following the grid as it scrolls. A grid child: the
 * app hands it the grid's geometry.
 */
export function OutlineBars({ geometry }: { geometry: GridGeometry }) {
  const store = useSheetsStore();
  useSheets((state) => state.revision);
  const sheet = activeSheetOf(store.getState());
  const { cells, rect } = geometry;

  const bar = (axis: Axis) => {
    const depth = outlineDepth(sheet.outline, axis);
    if (!depth) return null;
    const rows = axis === 'rows';
    const thickness = outlineBarSize(depth);
    return (
      <div
        style={{
          position: 'absolute',
          left: rows ? -thickness : 0,
          top: rows ? 0 : -thickness,
          pointerEvents: 'auto',
        }}
      >
        <OutlineBar
          axis={axis}
          depth={depth}
          groups={outlineGroups(axisOf(sheet, axis))}
          length={rows ? cells.top + cells.height : cells.left + cells.width}
          headerSize={rows ? cells.top : cells.left}
          place={(index) => {
            const at = rows
              ? rect({ top: index, bottom: index, left: 0, right: 0 })
              : rect({ top: 0, bottom: 0, left: index, right: index });
            return rows
              ? { offset: at.top - cells.top, size: at.height }
              : { offset: at.left - cells.left, size: at.width };
          }}
          onLevel={(level) => showOutlineLevel(store, axis, level)}
          onToggle={(target) => toggleOutlineGroup(store, axis, target)}
        />
      </div>
    );
  };

  return (
    <>
      {bar('rows')}
      {bar('cols')}
    </>
  );
}
