import { motion } from 'framer-motion';

import type { AppManifest } from '@/apps/types';

import styles from './Launcher.module.css';

/** Apps previewed on a folder's tile. */
const PREVIEW = 9;

/** A folder in the Launcher grid: a frosted tile showing its first apps. */
export function FolderTile({
  name,
  apps,
  size,
  index,
  selected,
  onOpen,
}: {
  name: string;
  apps: AppManifest[];
  size: number;
  /** Position in the grid, for the staggered entrance. */
  index: number;
  selected: boolean;
  onOpen: () => void;
}) {
  // Sized like an app icon's plate, which leaves a margin in its box.
  const plate = Math.round(size * 0.88);
  const margin = (size - plate) / 2;
  // A 3 × 3 grid of cells, worked out in pixels so it always fits the plate.
  const padding = Math.round(plate * 0.12);
  const gap = Math.max(2, Math.round(plate * 0.04));
  const cell = Math.floor((plate - 2 * padding - 2 * gap) / 3);
  // Each icon's own plate fills its cell; its transparent margin overhangs.
  const mini = Math.round(cell / 0.88);
  const overhang = -(mini - cell) / 2;
  return (
    <motion.button
      type="button"
      className={styles.app}
      data-selected={selected || undefined}
      aria-label={`${name} folder, ${apps.length} apps`}
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{
        delay: Math.min(index * 0.012, 0.2),
        type: 'spring',
        stiffness: 380,
        damping: 28,
      }}
      whileTap={{ scale: 0.9 }}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
    >
      <div
        className={styles.folderTile}
        style={{
          width: plate,
          height: plate,
          margin,
          gap,
          gridTemplateColumns: `repeat(3, ${cell}px)`,
          gridAutoRows: `${cell}px`,
        }}
      >
        {apps.slice(0, PREVIEW).map((app) => (
          <div key={app.id} className={styles.folderMini} style={{ margin: overhang }}>
            <app.icon size={mini} />
          </div>
        ))}
      </div>
      <span>{name}</span>
    </motion.button>
  );
}

/** An open folder: its apps on a frosted panel over the Launcher. */
export function FolderPanel({
  name,
  apps,
  iconSize,
  cellWidth,
  onLaunch,
  onClose,
}: {
  name: string;
  apps: AppManifest[];
  iconSize: number;
  cellWidth: number;
  onLaunch: (app: AppManifest) => void;
  onClose: () => void;
}) {
  const columns = Math.min(apps.length, apps.length > 9 ? 5 : 3);
  return (
    <motion.div
      className={styles.folderBackdrop}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
    >
      <motion.div
        className={styles.folderPanel}
        role="dialog"
        aria-label={name}
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.85, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className={styles.folderName}>{name}</h2>
        <div
          className={styles.folderGrid}
          style={{ gridTemplateColumns: `repeat(${columns}, ${cellWidth}px)` }}
        >
          {apps.map((app, index) => (
            <motion.button
              key={app.id}
              type="button"
              className={styles.app}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: Math.min(index * 0.015, 0.2) }}
              whileTap={{ scale: 0.9 }}
              onClick={() => onLaunch(app)}
            >
              <app.icon size={iconSize} />
              <span>{app.name}</span>
            </motion.button>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
