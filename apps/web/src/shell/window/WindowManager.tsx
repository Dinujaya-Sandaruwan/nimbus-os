import { AnimatePresence, motion } from 'framer-motion';

import { getWorkArea } from '@/stores/layout';
import { useWindowsStore } from '@/stores/windows';

import { snapBounds } from './geometry';
import { useSnapPreview } from './snap-preview';
import { Window } from './Window';
import styles from './WindowManager.module.css';

/**
 * Renders every window. Windows are kept in a stable DOM order (by id) and
 * stacked with z-index, because moving DOM nodes would reload iframes and
 * reset app state.
 */
export function WindowManager() {
  const windows = useWindowsStore((s) => s.windows);
  const order = useWindowsStore((s) => s.order);
  const focusedId = useWindowsStore((s) => s.focusedId);
  const activeSpace = useWindowsStore((s) => s.activeSpace);
  const ids = Object.keys(windows).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));

  return (
    <div className={styles.layer}>
      <SnapPreview />
      <AnimatePresence>
        {ids.map((id) => {
          const entry = windows[id];
          if (!entry) return null;
          return (
            <div
              key={id}
              className={styles.space}
              data-offscreen={entry.space !== activeSpace || undefined}
              style={{ '--space-offset': entry.space - activeSpace } as React.CSSProperties}
            >
              <Window entry={entry} focused={focusedId === id} zIndex={order.indexOf(id) + 1} />
            </div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function SnapPreview() {
  const zone = useSnapPreview((s) => s.zone);
  const bounds = zone ? snapBounds(zone, getWorkArea()) : null;
  return (
    <AnimatePresence>
      {bounds && (
        <motion.div
          className={styles.snap}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1, ...bounds }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 500, damping: 40 }}
          style={{ left: 0, top: 0 }}
        />
      )}
    </AnimatePresence>
  );
}
