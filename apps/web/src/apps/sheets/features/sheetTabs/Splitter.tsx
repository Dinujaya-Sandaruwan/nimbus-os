import type { PointerEvent } from 'react';

import styles from './SheetTabs.module.css';

/** How much of the strip the sheet tabs start with, and the least either side keeps. */
export const TAB_SHARE = 0.6;
const LEAST = 0.1;

/**
 * The grip between the sheet tabs and the horizontal scroll bar: drag it
 * to give the tabs more or less of the strip, double-click to put it back.
 */
export function Splitter({
  share,
  onChange,
}: {
  share: number;
  onChange: (share: number) => void;
}) {
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const strip = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!strip?.width) return;
    const next = (event.clientX - strip.left) / strip.width;
    onChange(Math.min(1 - LEAST, Math.max(LEAST, next)));
  };
  return (
    <div
      className={styles.splitter}
      role="separator"
      aria-orientation="vertical"
      aria-label="Sheet tabs and scroll bar"
      aria-valuenow={Math.round(share * 100)}
      aria-valuemin={LEAST * 100}
      aria-valuemax={(1 - LEAST) * 100}
      title="Drag to show more or fewer sheet tabs"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={move}
      onDoubleClick={() => onChange(TAB_SHARE)}
    />
  );
}
