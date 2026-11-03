import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

import styles from './Workspace.module.css';

interface ResizeHandleProps {
  label: string;
  /** Which edge of the panel the handle sits on. */
  edge: 'right' | 'left';
  panel: RefObject<HTMLElement | null>;
  width: number;
  min: number;
  max: number;
  /** What a double click goes back to. */
  initial: number;
  onResize: (width: number) => void;
}

const KEY_STEP = 16;
/** A drag never leaves the note less than this, whatever the panel's limit. */
const NOTE_KEEPS = 320;

/**
 * The strip along a panel's edge. A drag sets the panel's width directly and
 * only reports at the end, so the panels' contents don't redraw on every move.
 */
export function ResizeHandle({
  label,
  edge,
  panel,
  width,
  min,
  max,
  initial,
  onResize,
}: ResizeHandleProps) {
  const dragging = useRef(false);

  const clamp = (wanted: number) => {
    const room = panel.current?.parentElement?.clientWidth ?? 0;
    // jsdom and a window not laid out yet have no width, and so no opinion.
    const roomy = room ? Math.max(min, room - NOTE_KEEPS) : max;
    return Math.round(Math.max(min, Math.min(max, roomy, wanted)));
  };

  const onPointerDown = (event: PointerEvent) => {
    const element = panel.current;
    if (event.button !== 0 || !element || dragging.current) return;
    event.preventDefault();
    event.stopPropagation();
    dragging.current = true;
    const startX = event.clientX;
    const startWidth = element.getBoundingClientRect().width || width;
    let latest = width;
    const widthAt = (x: number) => clamp(startWidth + (edge === 'right' ? x - startX : startX - x));
    const onMove = (move: globalThis.PointerEvent) => {
      latest = widthAt(move.clientX);
      element.style.width = `${latest}px`;
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      document.body.style.removeProperty('cursor');
      dragging.current = false;
      onResize(latest);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    document.body.style.cursor = 'col-resize';
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const grow = edge === 'right' ? 'ArrowRight' : 'ArrowLeft';
    const shrink = edge === 'right' ? 'ArrowLeft' : 'ArrowRight';
    if (event.key !== grow && event.key !== shrink) return;
    event.preventDefault();
    onResize(clamp(width + (event.key === grow ? KEY_STEP : -KEY_STEP)));
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      className={`${styles.resize} ${edge === 'right' ? styles.resizeRight : styles.resizeLeft}`}
      onPointerDown={onPointerDown}
      onDoubleClick={() => onResize(initial)}
      onKeyDown={onKeyDown}
    />
  );
}
