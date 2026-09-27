import { motion, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { registerDockTarget } from './targets';
import styles from './Dock.module.css';

/** How a dock item takes drops, e.g. files dragged onto the Trash. */
export interface DockDrop {
  active: boolean;
  onDragOver: (event: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (event: React.DragEvent) => void;
}

interface DockItemProps {
  id: string;
  label: string;
  icon: ReactNode;
  /** Pointer position along the dock's axis, or Infinity when outside. */
  pointer: MotionValue<number>;
  vertical: boolean;
  baseSize: number;
  maxSize: number;
  running?: boolean;
  bouncing?: boolean;
  onClick?: () => void;
  onContextMenu?: (event: React.MouseEvent) => void;
  drop?: DockDrop;
}

/** How far from the pointer (in px) icons are still magnified. */
const RANGE = 150;

export function DockItem({
  id,
  label,
  icon,
  pointer,
  vertical,
  baseSize,
  maxSize,
  running = false,
  bouncing = false,
  onClick,
  onContextMenu,
  drop,
}: DockItemProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [hovered, setHovered] = useState(false);

  // Distance from the pointer to this icon's centre drives a smooth,
  // cosine-shaped size curve, sprung so it settles without jitter.
  const target = useTransform(pointer, (value) => {
    const element = ref.current;
    if (!element || !Number.isFinite(value)) return baseSize;
    const rect = element.getBoundingClientRect();
    const centre = vertical ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
    const distance = Math.abs(value - centre);
    if (distance >= RANGE) return baseSize;
    const falloff = (Math.cos((distance / RANGE) * Math.PI) + 1) / 2;
    return baseSize + (maxSize - baseSize) * falloff;
  });
  const size = useSpring(target, { mass: 0.1, stiffness: 190, damping: 14 });

  useEffect(() => {
    const element = ref.current;
    return element ? registerDockTarget(id, element) : undefined;
  }, [id]);

  return (
    <motion.button
      ref={ref}
      type="button"
      className={styles.item}
      style={{ width: size, height: size }}
      aria-label={label}
      data-running={running || undefined}
      data-drop-target={drop?.active || undefined}
      onClick={onClick}
      onContextMenu={onContextMenu}
      onDragOver={drop?.onDragOver}
      onDragLeave={drop?.onDragLeave}
      onDrop={drop?.onDrop}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <motion.span
        className={styles.icon}
        animate={
          bouncing
            ? { y: vertical ? 0 : [0, -24, 0, -12, 0], x: vertical ? [0, 18, 0, 9, 0] : 0 }
            : { x: 0, y: 0 }
        }
        transition={{ duration: 0.9, ease: 'easeOut' }}
        whileTap={{ scale: 0.92, filter: 'brightness(0.8)' }}
      >
        {icon}
      </motion.span>
      {running && <span className={styles.dot} aria-hidden />}
      {hovered && <span className={styles.tooltip}>{label}</span>}
    </motion.button>
  );
}
