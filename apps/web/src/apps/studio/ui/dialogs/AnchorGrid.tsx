/**
 * The 3×3 anchor picker of Canvas Size: arrows point from the chosen cell
 * to where the canvas grows.
 */
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  type LucideIcon,
} from 'lucide-react';

import type { Anchor } from '../../engine/image-ops';
import styles from './dialogs.module.css';

const ANCHORS: Anchor[] = [
  'top-left',
  'top',
  'top-right',
  'left',
  'center',
  'right',
  'bottom-left',
  'bottom',
  'bottom-right',
];

const ARROWS: Record<string, LucideIcon> = {
  '-1,-1': ArrowUpLeft,
  '0,-1': ArrowUp,
  '1,-1': ArrowUpRight,
  '-1,0': ArrowLeft,
  '1,0': ArrowRight,
  '-1,1': ArrowDownLeft,
  '0,1': ArrowDown,
  '1,1': ArrowDownRight,
};

export function AnchorGrid({ value, onChange }: { value: Anchor; onChange: (a: Anchor) => void }) {
  const at = ANCHORS.indexOf(value);
  const [ax, ay] = [at % 3, Math.floor(at / 3)];
  return (
    <div className={styles.anchors} role="radiogroup" aria-label="Anchor">
      {ANCHORS.map((anchor, i) => {
        const dx = (i % 3) - ax;
        const dy = Math.floor(i / 3) - ay;
        const Arrow = Math.abs(dx) <= 1 && Math.abs(dy) <= 1 ? ARROWS[`${dx},${dy}`] : undefined;
        return (
          <button
            key={anchor}
            type="button"
            role="radio"
            aria-checked={anchor === value}
            aria-label={anchor}
            className={styles.anchor}
            data-active={anchor === value || undefined}
            onClick={() => onChange(anchor)}
          >
            {Arrow && <Arrow size={12} />}
          </button>
        );
      })}
    </div>
  );
}
