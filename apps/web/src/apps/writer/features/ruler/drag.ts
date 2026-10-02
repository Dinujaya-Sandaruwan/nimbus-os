import type { PointerEvent as ReactPointerEvent } from 'react';

/**
 * Follows the pointer from a press on a ruler until it's let go, keeping
 * the focus in the text as Word's rulers do.
 */
export function followPointer(
  event: ReactPointerEvent,
  move: (event: PointerEvent) => void,
  end: (event: PointerEvent) => void,
  cancel: () => void,
): void {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  const onMove = (next: PointerEvent) => move(next);
  const onUp = (next: PointerEvent) => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    end(next);
  };
  const onCancel = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    cancel();
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  move(event.nativeEvent);
}
