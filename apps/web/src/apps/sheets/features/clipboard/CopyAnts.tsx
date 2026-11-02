import type { PaneGeometry } from '../../shared/grid/contracts';
import { useSheetsStore } from '../../shared/store/store';

import { useCopyMode } from './clip';
import styles from './Clipboard.module.css';

/**
 * The marching border round cells copied or cut, while copy mode lasts.
 * A GridOverlay: the app hands it to the grid.
 */
export function CopyAnts({ pane }: { pane: PaneGeometry }) {
  const clip = useCopyMode(useSheetsStore());
  if (clip?.sheetId !== pane.sheet.id) return null;
  return (
    <>
      {clip.ranges.map((range, index) => {
        const rect = pane.rect(range);
        if (rect.left > pane.width || rect.top > pane.height) return null;
        if (rect.left + rect.width < 0 || rect.top + rect.height < 0) return null;
        return (
          <div
            key={index}
            className={styles.ants}
            data-copy-ants=""
            style={{
              left: rect.left - 1,
              top: rect.top - 1,
              width: rect.width + 2,
              height: rect.height + 2,
            }}
          />
        );
      })}
    </>
  );
}
