import type { PaneGeometry, Rect } from '../../shared/grid/contracts';
import { activeRangeOf } from '../../shared/store/selection';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import styles from './FillHandle.module.css';
import { fillDownBeside, handleDrag } from './handle';
import { HANDLE_ATTRIBUTE, useHandleDrag } from './handleDrag';

const box = (rect: Rect) => ({
  left: rect.left,
  top: rect.top,
  width: rect.width,
  height: rect.height,
});

/**
 * The fill handle's working part, over the square the grid draws at the
 * selection's corner: dragging it fills (fillHandleDown takes the press),
 * double-clicking fills down beside the data, and while it drags the
 * cells it will fill are outlined. A GridOverlay: the app hands it to
 * the grid.
 */
export function FillHandle({ pane }: { pane: PaneGeometry }) {
  const store = useSheetsStore();
  const selection = useSheets((state) => state.selection);
  const editing = useSheets((state) => state.edit !== null);
  const drag = useHandleDrag(store);
  if (editing || selection.ranges.length !== 1) return null;
  const range = activeRangeOf(selection);
  const rect = pane.rect(range);
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;
  const inPane = right >= 0 && bottom >= 0 && right <= pane.width && bottom <= pane.height;
  const planned = drag ? handleDrag(range, drag.to) : null;
  return (
    <>
      {planned && (
        <div
          className={styles.preview}
          style={box(pane.rect(planned.range))}
          data-fill-preview=""
        />
      )}
      {planned?.kind === 'shrink' && (
        <div className={styles.clearing} style={box(pane.rect(planned.cleared))} />
      )}
      {inPane && (
        <div
          className={styles.handle}
          {...{ [HANDLE_ATTRIBUTE]: '' }}
          aria-hidden="true"
          style={{ left: right - 6, top: bottom - 6 }}
          onDoubleClick={(event) => {
            event.stopPropagation();
            fillDownBeside(store);
          }}
        />
      )}
    </>
  );
}
