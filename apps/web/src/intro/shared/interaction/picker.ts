import { type Camera, type Intersection, type Object3D, Raycaster, Vector2 } from 'three';

export interface Hotspot {
  /** Objects that count as this hotspot when the pointer is over them. */
  targets: Object3D[];
  cursor?: string;
  /** Checked on every pick; a disabled hotspot is transparent to the pointer. */
  enabled?: () => boolean;
  onEnter?: () => void;
  onLeave?: () => void;
  onClick?: (hit: Intersection) => void;
}

const CLICK_SLOP_PX = 8;

/**
 * Pointer picking against a short list of hotspots (not the whole scene).
 * The hover target is re-checked every frame because the camera drifts even
 * when the pointer is still. A "click" is a press and release that barely
 * moved, which keeps touch scrolling and drags from triggering anything.
 * `onChange` hears whenever the hovered hotspot changes, so the change can be drawn.
 */
export function createPicker(
  element: HTMLElement,
  camera: Camera,
  { onChange }: { onChange?: () => void } = {},
) {
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const hotspots: Hotspot[] = [];
  let hasPointer = false;
  let hovered: Hotspot | null = null;
  let press: { x: number; y: number; id: number } | null = null;

  function setPointer(event: PointerEvent): void {
    const rect = element.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    hasPointer = true;
  }

  function pick(): { hotspot: Hotspot; hit: Intersection } | null {
    if (!hasPointer) return null;
    raycaster.setFromCamera(pointer, camera);
    let best: { hotspot: Hotspot; hit: Intersection } | null = null;
    for (const hotspot of hotspots) {
      if (hotspot.enabled && !hotspot.enabled()) continue;
      const hits = raycaster.intersectObjects(hotspot.targets, true);
      const hit = hits[0];
      if (hit && (!best || hit.distance < best.hit.distance)) best = { hotspot, hit };
    }
    return best;
  }

  function setHovered(next: Hotspot | null): void {
    if (next === hovered) return;
    hovered?.onLeave?.();
    hovered = next;
    hovered?.onEnter?.();
    element.style.cursor = hovered?.cursor ?? '';
    onChange?.();
  }

  function onPointerMove(event: PointerEvent): void {
    setPointer(event);
  }

  function onPointerDown(event: PointerEvent): void {
    setPointer(event);
    press = { x: event.clientX, y: event.clientY, id: event.pointerId };
  }

  function onPointerUp(event: PointerEvent): void {
    if (press?.id !== event.pointerId) return;
    const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    press = null;
    if (moved > CLICK_SLOP_PX) return;
    setPointer(event);
    const found = pick();
    found?.hotspot.onClick?.(found.hit);
    if (event.pointerType !== 'mouse') {
      // Touch has no hover; do not leave a highlight behind after a tap.
      hasPointer = false;
      setHovered(null);
    }
  }

  function onPointerLeave(): void {
    hasPointer = false;
    setHovered(null);
  }

  element.addEventListener('pointermove', onPointerMove);
  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('pointerup', onPointerUp);
  element.addEventListener('pointerleave', onPointerLeave);

  return {
    add(hotspot: Hotspot): void {
      hotspots.push(hotspot);
    },
    /** Re-evaluates hover; call once per frame. */
    update(): void {
      setHovered(pick()?.hotspot ?? null);
    },
    /** Drops the current hover (e.g. while a camera move owns the screen). */
    clear(): void {
      setHovered(null);
    },
    dispose(): void {
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointerup', onPointerUp);
      element.removeEventListener('pointerleave', onPointerLeave);
      setHovered(null);
    },
  };
}

export type Picker = ReturnType<typeof createPicker>;
