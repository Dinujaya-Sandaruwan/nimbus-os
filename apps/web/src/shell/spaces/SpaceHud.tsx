import { AnimatePresence, motion } from 'framer-motion';

import { useWindowsStore } from '@/stores/windows';
import { useSpaceHud } from '@/system/shortcut-manager';

import styles from './SpaceHud.module.css';

/** A small indicator of the active desktop shown after switching. */
export function SpaceHud() {
  const visible = useSpaceHud((s) => s.visible);
  const activeSpace = useWindowsStore((s) => s.activeSpace);
  const spaceCount = useWindowsStore((s) => s.spaceCount);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className={styles.hud}
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={{ duration: 0.16 }}
          role="status"
        >
          <div className={styles.cells}>
            {Array.from({ length: spaceCount }, (_, i) => (
              <span key={i} className={styles.cell} data-active={i === activeSpace || undefined} />
            ))}
          </div>
          <span className={styles.label}>Desktop {activeSpace + 1}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
