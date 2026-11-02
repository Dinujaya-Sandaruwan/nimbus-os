import type { MouseEvent, PointerEvent } from 'react';

import { useWindow } from '@/shell/window/WindowContext';

const CONTROLS = 'button, input, select, [role="menu"], [role="tab"], [data-no-drag]';

/** Moves the window from empty space in a bar, but not from its controls. */
export function useDragHandle() {
  const window = useWindow();
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if ((event.target as HTMLElement).closest(CONTROLS)) return;
      window.startDrag(event);
    },
    onDoubleClick: (event: MouseEvent) => {
      if ((event.target as HTMLElement).closest(CONTROLS)) return;
      window.toggleMaximize();
    },
  };
}
