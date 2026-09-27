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
  selected,
  onOpen,
}: {
  name: string;
  apps: AppManifest[];
  size: number;
  selected: boolean;
  onOpen: () => void;
}) {
  const mini = Math.round(size * 0.22);
  return (
    <button
      type="button"
      className={styles.app}
      data-selected={selected || undefined}
      aria-label={`${name} folder, ${apps.length} apps`}
      onClick={(event) => {
        event.stopPropagation();
        onOpen();
      }}
    >
      <div className={styles.folderTile} style={{ width: size, height: size }}>
        {apps.slice(0, PREVIEW).map((app) => (
          <app.icon key={app.id} size={mini} />
        ))}
      </div>
      <span>{name}</span>
    </button>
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
