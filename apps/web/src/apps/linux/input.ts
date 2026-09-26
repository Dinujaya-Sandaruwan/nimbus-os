/**
 * Pointer input for Linux windows and popups. The X screen lies exactly
 * under the page, so page coordinates are X coordinates.
 */
import { useLinuxStore } from '@/system/linux/store';
import { machine } from '@/system/vm/machine';
import type { DisplayInput } from '@/system/vm/worker/types';

/** Wheel distance, in pixels, of one wheel step in the guest. */
const WHEEL_STEP = 100;
const LINE_HEIGHT = 33;

type Buttons = NonNullable<DisplayInput['buttons']>;

export const NO_BUTTONS: Buttons = [false, false, false];

export function buttonsOf(event: Pick<PointerEvent, 'buttons'>): Buttons {
  return [(event.buttons & 1) !== 0, (event.buttons & 4) !== 0, (event.buttons & 2) !== 0];
}

/** Moves the X pointer to a page position, with the given buttons held. */
export function pointAt(clientX: number, clientY: number, buttons: Buttons): void {
  const screen = useLinuxStore.getState().screen;
  if (!screen) return;
  machine.sendPointer({
    x: Math.min(screen.width - 1, Math.max(0, clientX)),
    y: Math.min(screen.height - 1, Math.max(0, clientY)),
    // Any PS/2 movement makes the guest read the new position.
    dx: 1,
    buttons,
  });
}

/**
 * Parks the pointer on the root window, where nothing reacts to it, so
 * Linux windows stop showing hover effects once the pointer leaves them.
 * Clicking there closes open menus. Linux windows never cover the top left
 * corner, which lies under the menu bar (full-screen ones aside).
 */
export function pointAtRoot(click = false): void {
  if (click) pointAt(0, 0, [true, false, false]);
  pointAt(0, 0, NO_BUTTONS);
}

/** Turns wheel events into wheel steps; call with each event. */
export function wheelSender(): (event: WheelEvent) => void {
  let distance = 0;
  return (event) => {
    event.preventDefault();
    pointAt(event.clientX, event.clientY, buttonsOf(event));
    distance +=
      event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * LINE_HEIGHT : event.deltaY;
    const steps = Math.trunc(distance / WHEEL_STEP);
    if (steps) {
      distance -= steps * WHEEL_STEP;
      machine.sendPointer({ wheel: steps });
    }
  };
}
