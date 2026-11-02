import { useState, type PointerEvent } from 'react';

import { SPLIT_BAR } from '../../shared/layout/axes';
import type { SheetSplit } from '../../shared/model/sheet';
import { useSheetsStore } from '../../shared/store/store';

import { moveSplit } from './split';
import styles from './SplitBars.module.css';

interface Dragging {
  x: number | null;
  y: number | null;
}

/**
 * A split window's bars, over the cells. Dragging one shows where it goes
 * and moves it on release; double-clicking one takes it away.
 */
export function SplitBars({ split }: { split: SheetSplit }) {
  const store = useSheetsStore();
  const [drag, setDrag] = useState<Dragging | null>(null);

  const press = (event: PointerEvent<HTMLDivElement>, along: 'x' | 'y' | 'both') => {
    if (event.button !== 0) return;
    // Keep the cells beneath from starting a selection.
    event.stopPropagation();
    event.preventDefault();
    const bar = event.currentTarget;
    const area = bar.parentElement;
    if (!area) return;
    bar.setPointerCapture(event.pointerId);
    const at = (move: { clientX: number; clientY: number }): Dragging => {
      const rect = area.getBoundingClientRect();
      return {
        x: along === 'y' ? null : move.clientX - rect.left - SPLIT_BAR / 2,
        y: along === 'x' ? null : move.clientY - rect.top - SPLIT_BAR / 2,
      };
    };
    setDrag(at(event));
    const onMove = (move: globalThis.PointerEvent) => setDrag(at(move));
    const onUp = (up: globalThis.PointerEvent) => {
      bar.removeEventListener('pointermove', onMove);
      bar.removeEventListener('pointerup', onUp);
      bar.removeEventListener('pointercancel', onUp);
      setDrag(null);
      if (up.type === 'pointercancel') return;
      const end = at(up);
      moveSplit(store, end.x ?? split.x, end.y ?? split.y);
    };
    bar.addEventListener('pointermove', onMove);
    bar.addEventListener('pointerup', onUp);
    bar.addEventListener('pointercancel', onUp);
  };

  const remove = (along: 'x' | 'y') => () =>
    moveSplit(store, along === 'x' ? 0 : split.x, along === 'y' ? 0 : split.y);

  return (
    <>
      {split.y > 0 && (
        <div
          className={`${styles.bar} ${styles.row}`}
          style={{ top: split.y, height: SPLIT_BAR }}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Horizontal split bar"
          onPointerDown={(event) => press(event, 'y')}
          onDoubleClick={remove('y')}
        />
      )}
      {split.x > 0 && (
        <div
          className={`${styles.bar} ${styles.col}`}
          style={{ left: split.x, width: SPLIT_BAR }}
          role="separator"
          aria-orientation="vertical"
          aria-label="Vertical split bar"
          onPointerDown={(event) => press(event, 'x')}
          onDoubleClick={remove('x')}
        />
      )}
      {split.x > 0 && split.y > 0 && (
        <div
          className={`${styles.bar} ${styles.cross}`}
          style={{ left: split.x, top: split.y, width: SPLIT_BAR, height: SPLIT_BAR }}
          onPointerDown={(event) => press(event, 'both')}
        />
      )}
      {drag?.y != null && (
        <div
          className={styles.ghost}
          style={{ left: 0, right: 0, top: drag.y, height: SPLIT_BAR }}
        />
      )}
      {drag?.x != null && (
        <div
          className={styles.ghost}
          style={{ top: 0, bottom: 0, left: drag.x, width: SPLIT_BAR }}
        />
      )}
    </>
  );
}
