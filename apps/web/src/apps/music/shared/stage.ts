/**
 * Where YouTube's player appears. Moving an iframe in the page reloads it, so
 * the player stays put in one place and is positioned over whichever spot on
 * screen ("slot") wants it. The most important slot wins, then the newest.
 */
import { useEffect, type RefObject } from 'react';
import { create } from 'zustand';

interface Slot {
  element: HTMLElement;
  priority: number;
}

const useStageStore = create<{ slots: Slot[] }>()(() => ({ slots: [] }));

export function registerSlot(element: HTMLElement, priority: number): () => void {
  const slot: Slot = { element, priority };
  useStageStore.setState(({ slots }) => ({ slots: [...slots, slot] }));
  return () => useStageStore.setState(({ slots }) => ({ slots: slots.filter((s) => s !== slot) }));
}

export function activeSlot(slots: Slot[] = useStageStore.getState().slots): HTMLElement | null {
  let best: Slot | null = null;
  for (const slot of slots) if (!best || slot.priority >= best.priority) best = slot;
  return best?.element ?? null;
}

export const useActiveSlot = (): HTMLElement | null => useStageStore((s) => activeSlot(s.slots));

/** Offers an element as a place for the player, while `wanted`. */
export function useSlot(ref: RefObject<HTMLElement | null>, wanted: boolean, priority: number) {
  useEffect(() => {
    const element = ref.current;
    if (!wanted || !element) return;
    return registerSlot(element, priority);
  }, [ref, wanted, priority]);
}

/**
 * Where an element sits within an ancestor, untouched by transforms on the
 * window around them, which would throw off `getBoundingClientRect`.
 */
export function offsetWithin(
  element: HTMLElement,
  root: HTMLElement,
): { x: number; y: number; width: number; height: number } {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = element;
  while (node && node !== root) {
    x += node.offsetLeft;
    y += node.offsetTop;
    const parent = node.offsetParent as HTMLElement | null;
    if (parent) {
      x += parent.clientLeft;
      y += parent.clientTop;
    }
    node = parent;
  }
  return { x, y, width: element.offsetWidth, height: element.offsetHeight };
}
