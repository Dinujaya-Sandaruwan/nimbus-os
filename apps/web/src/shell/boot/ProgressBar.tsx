import { motion, useMotionValueEvent, useSpring } from 'framer-motion';
import { useEffect } from 'react';

import styles from './BootScreen.module.css';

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
  const progress = useSpring(from, { stiffness: 60, damping: 20, restDelta: 0.001 });

  useEffect(() => {
    progress.set(Math.min(1, Math.max(from, value)));
  }, [progress, value, from]);

  useMotionValueEvent(progress, 'animationComplete', () => {
    if (progress.get() >= 0.999) onComplete?.();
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
