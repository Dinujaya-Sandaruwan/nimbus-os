/**
 * Guides: dragged out of the rulers, moved with the Move tool, removed by
 * dragging them back off the canvas. Each change is a history step.
 */
import { newId, type Doc, type Guide } from '../engine/document';
import type { Point } from '../engine/pixels';
import type { Studio, StudioStore } from '../state/store';

/** How close to a guide the pointer has to be to grab it, in screen pixels. */
const GRAB = 4;

export function guideAt(
  state: Pick<Studio, 'doc' | 'view' | 'showGuides'>,
  screen: Point,
): Guide | null {
  if (!state.showGuides) return null;
  const { doc, view } = state;
  for (let i = doc.guides.length - 1; i >= 0; i--) {
    const guide = doc.guides[i];
    if (!guide) continue;
    const at =
      guide.orientation === 'vertical'
        ? guide.position * view.zoom + view.x - screen.x
        : guide.position * view.zoom + view.y - screen.y;
    if (Math.abs(at) <= GRAB) return guide;
  }
  return null;
}

/** Where a guide would land for a pointer, or null when that's off the canvas. */
export function guidePosition(
  doc: Pick<Doc, 'width' | 'height'>,
  orientation: Guide['orientation'],
  point: Point,
): number | null {
  const value = Math.round(orientation === 'vertical' ? point.x : point.y);
  const limit = orientation === 'vertical' ? doc.width : doc.height;
  return value < 0 || value > limit ? null : value;
}

export interface GuideDrag {
  move: (point: Point) => void;
  up: (point: Point) => void;
  cancel: () => void;
}

/** Follows the pointer with a new guide, or with `existing`. */
export function dragGuide(
  store: StudioStore,
  orientation: Guide['orientation'],
  existing: Guide | null,
): GuideDrag {
  const id = existing?.id ?? newId();
  const others = (doc: Doc): Guide[] => doc.guides.filter((guide) => guide.id !== id);
  const draft = (point: Point): void => {
    const position = guidePosition(store.getState().doc, orientation, point);
    store.getState().set({
      draftGuide: { id, orientation, position: position ?? -1e6 },
    });
  };
  return {
    move: draft,
    up: (point) => {
      const state = store.getState();
      state.set({ draftGuide: null });
      const position = guidePosition(state.doc, orientation, point);
      if (position === null) {
        if (existing) state.commit('Remove Guide', { ...state.doc, guides: others(state.doc) });
        return;
      }
      if (existing?.position === position) return;
      const guides = [...others(state.doc), { id, orientation, position }];
      state.commit(existing ? 'Move Guide' : 'New Guide', { ...state.doc, guides });
    },
    cancel: () => store.getState().set({ draftGuide: null }),
  };
}

export function clearGuides(store: StudioStore): void {
  const state = store.getState();
  if (state.doc.guides.length) state.commit('Clear Guides', { ...state.doc, guides: [] });
}
