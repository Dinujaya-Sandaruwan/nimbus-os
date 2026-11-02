import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { placeSubmenu } from '../logic/placeSubmenu';

import styles from './CfMenu.module.css';

/**
 * A panel beside the row it sits in. It is `position: fixed` because the
 * popover around the menu scrolls, which would clip anything hung off its
 * edge; a fixed child takes the screen as its box instead, and stays a
 * DOM child so the popover still counts a press on it as inside.
 */
export function CfSubmenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    const row = element?.parentElement;
    if (!element || !row) return;
    const { width, height } = element.getBoundingClientRect();
    const { x, y } = placeSubmenu(
      row.getBoundingClientRect(),
      { width, height },
      { width: window.innerWidth, height: window.innerHeight },
    );
    element.style.left = `${String(x)}px`;
    element.style.top = `${String(y)}px`;
  }, []);

  return (
    <div ref={ref} className={styles.submenu} role="menu" aria-label={label}>
      {children}
    </div>
  );
}
