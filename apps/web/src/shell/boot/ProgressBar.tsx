import { motion, useMotionValueEvent, useSpring } from 'framer-motion';
import { useEffect, useRef } from 'react';

import styles from './BootScreen.module.css';

const SPRING = { stiffness: 60, damping: 20, restDelta: 0.001 };
/** The bar carried over from the 3D room: already moving, with the machine usually ready. */
const CARRIED_SPRING = { stiffness: 130, damping: 26, restDelta: 0.001 };
/** How near the end counts as there. */
const FULL_ENOUGH = 0.985;

interface ProgressBarProps {
  value: number;
  /** Where the bar starts. It stays there until `value` passes it, so it never runs backwards. */
  from?: number;
  /** Called once the animated bar has visibly reached the end. */
  onComplete?: () => void;
}

/**
 * Follows the real boot progress with a spring so the bar never jumps,
 * even though progress arrives in uneven steps.
 */
export function ProgressBar({ value, from = 0, onComplete }: ProgressBarProps) {
  const progress = useSpring(from, from > 0 ? CARRIED_SPRING : SPRING);
  const finished = useRef(false);

  useEffect(() => {
    progress.set(Math.min(1, Math.max(from, value)));
  }, [progress, value, from]);

  // Not waiting for the spring's last slow crawl: a full bar sitting still looks like a hang.
  useMotionValueEvent(progress, 'change', (current) => {
    if (finished.current || value < 1 || current < FULL_ENOUGH) return;
    finished.current = true;
    onComplete?.();
  });

  return (
    <div
      className={styles.track}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      <motion.div className={styles.fill} style={{ scaleX: progress }} />
    </div>
  );
}
