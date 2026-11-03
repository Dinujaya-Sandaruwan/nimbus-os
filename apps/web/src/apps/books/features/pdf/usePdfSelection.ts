import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from 'react';

import type { StageRect } from '../../shared/reader/popovers';
import type { Highlight } from '../../shared/types';

import styles from './pdf.module.css';
import { containsPoint, rotateRect } from './rects';
import { readSelection, type SelectedPart } from './selection';

export interface PdfSelected {
  parts: SelectedPart[];
  text: string;
  rect: StageRect;
  /** The highlight this is, if it's an existing one rather than a new selection. */
  highlight: Highlight | null;
}

/** Selecting text and clicking highlights. All of it happens by pointer in the scrolling stage. */
export function usePdfSelection(
  scroller: RefObject<HTMLDivElement | null>,
  rotation: number,
  highlights: Highlight[],
  onPress: () => void,
) {
  const [selected, setSelected] = useState<PdfSelected | null>(null);
  const pressing = useRef(false);
  /** A press that only dismissed something shouldn't also do what a click on the page does. */
  const dismissed = useRef(false);
  const rotationNow = useRef(rotation);
  useEffect(() => {
    rotationNow.current = rotation;
  }, [rotation]);

  useEffect(() => {
    const onUp = () => {
      const element = scroller.current;
      if (!pressing.current || !element) return;
      pressing.current = false;
      element.querySelector(`.${CSS.escape(styles.selecting ?? '')}`)?.classList.remove(styles.selecting ?? '');
      // The browser finishes the selection after this event.
      setTimeout(() => {
        const found = readSelection(element, rotationNow.current);
        if (!found) return;
        const stage = element.getBoundingClientRect();
        setSelected({
          parts: found.parts,
          text: found.text,
          rect: {
            left: found.box.left - stage.left,
            top: found.box.top - stage.top,
            width: found.box.width,
            height: found.box.height,
          },
          highlight: null,
        });
      }, 0);
    };
    document.addEventListener('pointerup', onUp);
    return () => {
      document.removeEventListener('pointerup', onUp);
    };
  }, [scroller]);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      const selection = window.getSelection();
      dismissed.current = Boolean(selection && !selection.isCollapsed);
      setSelected((current) => {
        if (current) dismissed.current = true;
        return null;
      });
      onPress();
      pressing.current = true;
      (event.target as HTMLElement).closest('[data-text-layer]')?.classList.add(styles.selecting ?? '');
    },
    [onPress],
  );

  /** Whether the click belongs to a selection or a highlight, rather than the page. */
  const claimClick = (event: MouseEvent<HTMLDivElement>): boolean => {
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) return true;
    if (dismissed.current) {
      dismissed.current = false;
      return true;
    }
    const element = scroller.current;
    const pageElement = (event.target as HTMLElement).closest<HTMLElement>('[data-page]');
    if (!element || !pageElement) return false;
    const page = Number(pageElement.dataset.page);
    const box = pageElement.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    for (const mark of highlights) {
      if (mark.anchor.kind !== 'pdf' || mark.anchor.page !== page) continue;
      const turned = mark.anchor.rects.map((rect) => rotateRect(rect, rotation));
      if (!turned.some((rect) => containsPoint(rect, x, y))) continue;
      const stage = element.getBoundingClientRect();
      const top = Math.min(...turned.map((rect) => rect[1]));
      const left = Math.min(...turned.map((rect) => rect[0]));
      const right = Math.max(...turned.map((rect) => rect[0] + rect[2]));
      const bottom = Math.max(...turned.map((rect) => rect[1] + rect[3]));
      setSelected({
        parts: [{ page, rects: mark.anchor.rects, text: mark.text }],
        text: mark.text,
        highlight: mark,
        rect: {
          left: box.left - stage.left + left * box.width,
          top: box.top - stage.top + top * box.height,
          width: (right - left) * box.width,
          height: (bottom - top) * box.height,
        },
      });
      return true;
    }
    return false;
  };

  return { selected, setSelected, onPointerDown, claimClick };
}
