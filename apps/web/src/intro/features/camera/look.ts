/** How far a press must travel before it turns the camera instead of clicking. */
const DRAG_SLOP_PX = 6;
const KEY_STEP = 0.25;

export interface LookInput {
  /** Turn the view by this much (radians); positive yaw turns right, positive pitch looks up. */
  turn(yaw: number, pitch: number): void;
  /** Multiply the zoom by `factor` (below 1 moves in). */
  zoom(factor: number): void;
  /** Only listen while the camera is free to look around. */
  enabled(): boolean;
  /** The first time the visitor looks around. */
  onFirstLook?: () => void;
}

/**
 * Drag (mouse or one finger) to look around, wheel or pinch to move in and
 * out, arrow keys for the same without a pointer. A press that barely moves
 * is left alone so the picker still sees it as a click.
 */
export function listenForLook(element: HTMLElement, input: LookInput) {
  const pointers = new Map<number, { x: number; y: number }>();
  let dragging = false;
  let start: { x: number; y: number } | null = null;
  let pinch = 0;
  let looked = false;

  const firstLook = (): void => {
    if (looked) return;
    looked = true;
    input.onFirstLook?.();
  };

  const spread = (): number => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  function onDown(event: PointerEvent): void {
    if (!input.enabled() || (event.pointerType === 'mouse' && event.button !== 0)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) start = { x: event.clientX, y: event.clientY };
    if (pointers.size === 2) pinch = spread();
  }

  function onMove(event: PointerEvent): void {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    if (!input.enabled()) {
      end();
      return;
    }
    const next = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, next);

    if (pointers.size >= 2) {
      const now = spread();
      if (pinch > 0 && now > 0) input.zoom(pinch / now);
      pinch = now;
      firstLook();
      return;
    }
    if (!dragging && start) {
      if (Math.hypot(next.x - start.x, next.y - start.y) < DRAG_SLOP_PX) return;
      dragging = true;
      element.setPointerCapture(event.pointerId);
      element.classList.add('is-dragging');
      firstLook();
    }
    if (!dragging) return;
    // Grab the room: dragging right swings it right, so the view turns left.
    const perPixel = Math.PI / Math.max(element.clientWidth, 1);
    input.turn(-(next.x - last.x) * perPixel, (next.y - last.y) * perPixel);
  }

  function end(): void {
    pointers.clear();
    start = null;
    pinch = 0;
    dragging = false;
    element.classList.remove('is-dragging');
  }

  function onUp(event: PointerEvent): void {
    pointers.delete(event.pointerId);
    if (pointers.size === 0) end();
    else pinch = spread();
  }

  function onWheel(event: WheelEvent): void {
    if (!input.enabled()) return;
    event.preventDefault();
    input.zoom(Math.exp(Math.max(-0.5, Math.min(0.5, event.deltaY * 0.0015))));
    firstLook();
  }

  function onKey(event: KeyboardEvent): void {
    if (!input.enabled() || event.altKey || event.metaKey || event.ctrlKey) return;
    const focused = document.activeElement;
    if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) return;
    const turns: Record<string, [number, number]> = {
      ArrowLeft: [-KEY_STEP, 0],
      ArrowRight: [KEY_STEP, 0],
      ArrowUp: [0, KEY_STEP / 2],
      ArrowDown: [0, -KEY_STEP / 2],
    };
    const step = turns[event.key];
    if (!step) return;
    event.preventDefault();
    input.turn(step[0], step[1]);
    firstLook();
  }

  element.addEventListener('pointerdown', onDown);
  element.addEventListener('pointermove', onMove);
  element.addEventListener('pointerup', onUp);
  element.addEventListener('pointercancel', onUp);
  element.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKey);

  return {
    /** True while a drag is turning the view. */
    get dragging(): boolean {
      return dragging;
    },
    dispose(): void {
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerup', onUp);
      element.removeEventListener('pointercancel', onUp);
      element.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      end();
    },
  };
}
