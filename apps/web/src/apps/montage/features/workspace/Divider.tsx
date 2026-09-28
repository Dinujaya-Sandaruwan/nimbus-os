/** The gap between two frames, dragged to share the space differently. */
import { useDock } from './context';
import styles from './Dock.module.css';
import { resize, type Split } from './layout';

/** The smallest a frame gets when a divider is dragged, in pixels. */
const MIN_SHARED = 80;
const MIN_FIXED = 28;

export function Divider({ split, index }: { split: Split; index: number }) {
  const { layout, onChange } = useDock();
  const row = split.direction === 'row';

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const container = event.currentTarget.parentElement;
    if (!container) return;
    const cells = [...container.querySelectorAll<HTMLElement>(':scope > [data-index]')];
    // Measure every child in pixels: shared children then take their
    // pixel length as their share, which keeps the others where they are.
    const base = cells.map((cell) => {
      const rect = cell.getBoundingClientRect();
      return row ? rect.width : rect.height;
    });
    const a = base[index] ?? 0;
    const b = base[index + 1] ?? 0;
    const minA = split.children[index]?.fixed === undefined ? MIN_SHARED : MIN_FIXED;
    const minB = split.children[index + 1]?.fixed === undefined ? MIN_SHARED : MIN_FIXED;
    const start = row ? event.clientX : event.clientY;
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);

    const move = (e: PointerEvent) => {
      const delta = (row ? e.clientX : e.clientY) - start;
      const nextA = Math.max(minA, Math.min(a + b - minB, a + delta));
      const lengths: Record<number, number> = Object.fromEntries(base.entries());
      lengths[index] = Math.round(nextA);
      lengths[index + 1] = Math.round(a + b - nextA);
      onChange(resize(layout, split.id, lengths));
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  return (
    <div
      className={styles.divider}
      data-direction={split.direction}
      role="separator"
      aria-orientation={row ? 'vertical' : 'horizontal'}
      onPointerDown={onPointerDown}
    />
  );
}
