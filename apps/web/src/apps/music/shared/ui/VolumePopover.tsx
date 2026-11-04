/**
 * Volume where there is no room for the slider: a button that opens it in a small popover. Its host
 * places the popover with `popoverClassName`, relative to whatever it wants it to line up with.
 */
import { useEffect, useRef, useState } from 'react';

import { Volume, VolumeIcon } from './Transport';
import styles from './VolumePopover.module.css';

export function VolumePopover({ popoverClassName }: { popoverClassName?: string | undefined }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    popover.current?.querySelector<HTMLElement>('[role="slider"]')?.focus();
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && root.current?.contains(event.target)) return;
      setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Esc belongs to this popover while it's open, not to Now Playing behind it.
      event.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  return (
    <div ref={root} className={styles.root}>
      <button
        ref={button}
        type="button"
        className={styles.button}
        aria-label="Volume"
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Volume"
        onClick={() => setOpen((was) => !was)}
      >
        <VolumeIcon />
      </button>
      {open && (
        <div
          ref={popover}
          className={`${styles.popover} ${popoverClassName ?? ''}`}
          role="dialog"
          aria-label="Volume"
        >
          <Volume />
        </div>
      )}
    </div>
  );
}
