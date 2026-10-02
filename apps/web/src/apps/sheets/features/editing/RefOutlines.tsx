import { useMemo } from 'react';

import type { PaneGeometry } from '../../shared/grid/contracts';
import { formulaRefs } from '../../shared/store/formulaRefs';
import { useSheets } from '../../shared/store/store';

import styles from './Editing.module.css';

/**
 * While a formula is typed, each reference it holds outlined on the grid
 * in its colour, with Excel's corner squares; the one being pointed at
 * marches. A GridOverlay: the app hands it to the grid.
 */
export function RefOutlines({ pane }: { pane: PaneGeometry }) {
  const text = useSheets((state) => state.edit?.text);
  const editSheet = useSheets((state) => state.edit?.sheetId);
  const pointing = useSheets((state) => state.edit?.pointing);
  const workbook = useSheets((state) => state.engine.workbook);
  const refs = useMemo(
    () =>
      text === undefined || editSheet === undefined ? [] : formulaRefs(text, workbook, editSheet),
    [text, editSheet, workbook],
  );
  const shown = refs.filter((ref) => ref.sheetId === pane.sheet.id);
  if (!shown.length) return null;
  return (
    <>
      {shown.map((ref, index) => {
        const rect = pane.rect(ref.range);
        if (rect.left > pane.width || rect.top > pane.height) return null;
        if (rect.left + rect.width < 0 || rect.top + rect.height < 0) return null;
        const marching = pointing?.start === ref.start && pointing.sheetId === ref.sheetId;
        return (
          <div
            key={`${String(ref.start)}-${String(index)}`}
            className={styles.outline}
            data-ref-outline=""
            data-pointing={marching || undefined}
            style={{
              left: rect.left - 1,
              top: rect.top - 1,
              width: rect.width + 1,
              height: rect.height + 1,
              color: ref.color,
            }}
          >
            {!marching &&
              (['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                <span
                  key={corner}
                  className={styles.corner}
                  style={{
                    [corner.startsWith('n') ? 'top' : 'bottom']: -3,
                    [corner.endsWith('w') ? 'left' : 'right']: -3,
                  }}
                />
              ))}
          </div>
        );
      })}
    </>
  );
}
