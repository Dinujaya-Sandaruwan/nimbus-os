import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { PopoverClass } from './popoverClass';
import styles from './Ribbon.module.css';

const MARGIN = 6;

interface Props {
  /** The control the popover drops down from. */
  anchor: HTMLElement;
  onClose: () => void;
  children: ReactNode;
  label?: string;
  /** Opens beside the anchor instead of below it, as submenus do. */
  side?: 'below' | 'right';
}

/**
 * A panel that drops down from a ribbon control: colour pickers, galleries
 * and grids. It closes on Escape and on a press anywhere else.
 */
export function Popover({ anchor, onClose, children, label, side = 'below' }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const extraClass = useContext(PopoverClass);
  const [position, setPosition] = useState({ x: -9999, y: -9999 });

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const place = () => {
      const rect = anchor.getBoundingClientRect();
      const { width, height } = element.getBoundingClientRect();
      let x = side === 'below' ? rect.left : rect.right;
      let y = side === 'below' ? rect.bottom + 2 : rect.top;
      if (x + width > window.innerWidth - MARGIN) {
        x = side === 'below' ? window.innerWidth - width - MARGIN : rect.left - width;
      }
      if (y + height > window.innerHeight - MARGIN) {
        y =
          side === 'below'
            ? Math.max(MARGIN, rect.top - height - 2)
            : window.innerHeight - height - MARGIN;
      }
      setPosition({ x: Math.max(MARGIN, x), y: Math.max(MARGIN, y) });
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    return () => observer.disconnect();
  }, [anchor, side]);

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
    <div
      ref={ref}
      className={extraClass ? `${styles.popover ?? ''} ${extraClass}` : styles.popover}
      role="dialog"
      aria-label={label}
      style={{ left: position.x, top: position.y }}
      onMouseDown={(event) => {
        // Keep the document's selection while choosing from the panel.
        if (!(event.target as HTMLElement).closest('input, textarea, select'))
          event.preventDefault();
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
