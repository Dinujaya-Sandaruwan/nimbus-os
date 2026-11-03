import styles from './Files.module.css';
import type { ViewMode } from './Toolbar';

const GRID_TILES = 15;
const LIST_ROWS = 12;

/**
 * Stands in for a folder's files until they arrive, so that a folder still being
 * read never looks empty. It waits a moment before showing, so a quick folder
 * doesn't flash, and says so in words if the machine is taking its time.
 */
export function FolderSkeleton({ view, note }: { view: ViewMode; note: string }) {
  return (
    <div className={styles.skeleton} role="status" aria-label={note} data-view={view}>
      {view === 'grid' ? (
        <div className={styles.skeletonGrid}>
          {Array.from({ length: GRID_TILES }, (_, index) => (
            <div key={index} className={styles.skeletonTile}>
              <span className={styles.skeletonIcon} />
              <span className={styles.skeletonLabel} />
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.skeletonList}>
          {Array.from({ length: LIST_ROWS }, (_, index) => (
            <div key={index} className={styles.skeletonRow}>
              <span className={styles.skeletonDot} />
              <span className={styles.skeletonLine} />
            </div>
          ))}
        </div>
      )}
      <p className={styles.skeletonNote}>{note}</p>
    </div>
  );
}
