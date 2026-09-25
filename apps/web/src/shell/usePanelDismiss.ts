import { useEffect, type RefObject } from 'react';

import { usePanels } from './panels';

/**
 * Closes the open menu bar panel on a press outside it. Presses on the
 * menu bar buttons that toggle panels are ignored; they toggle themselves.
 */
export function usePanelDismiss(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (ref.current?.contains(target)) return;
      if (target?.closest('[data-panel-toggle]')) return;
      usePanels.getState().close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') usePanels.getState().close();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [ref, active]);
}
