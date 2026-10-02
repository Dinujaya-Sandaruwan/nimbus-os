import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import styles from './ChartMenus.module.css';

const MARGIN = 6;

/**
 * A panel beside a chart's side buttons, as Excel's Chart Elements and
 * Chart Styles fly out. Unlike a ribbon popover it doesn't scroll, so its
 * arrow menus can stand out past its edge. Closes on Escape or a press
 * elsewhere.
 */
export function Flyout({
  anchor,
  onClose,
  children,
}: {
  anchor: HTMLElement;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x: -9999, y: -9999 });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const rect = anchor.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    let x = rect.right + 4;
    if (x + box.width > window.innerWidth - MARGIN) x = rect.left - box.width - 4;
    const y = Math.min(rect.top, window.innerHeight - box.height - MARGIN);
    setAt({ x: Math.max(MARGIN, x), y: Math.max(MARGIN, y) });
  }, [anchor]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (ref.current?.contains(target) || anchor.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div ref={ref} className={styles.flyoutLayer} style={{ left: at.x, top: at.y }}>
      {children}
    </div>,
    document.body,
  );
}
