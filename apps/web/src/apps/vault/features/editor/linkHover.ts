import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';

import { isNote } from '../../shared/resolve';

import { editorEnv, type EditorEnv } from './env';
import { isWidgetLink, linkAt, linkElement } from './links';
import { isSpanRevealed } from './reveal';

/** Where a link under the pointer goes, if that's a note to preview. */
function placeOf(view: EditorView, element: HTMLElement, env: EditorEnv) {
  const { noteTarget, noteHeading, noteBlock, openRel } = element.dataset;
  if (openRel !== undefined) return { rel: openRel, heading: null, block: null };
  if (noteTarget !== undefined) {
    return {
      rel: env.resolve(noteTarget),
      heading: noteHeading ?? null,
      block: noteBlock ?? null,
    };
  }
  if (isWidgetLink(element)) return null;
  const pos = view.posAtDOM(element);
  // A link showing its brackets is being edited, and a popover would only cover the work.
  if (isSpanRevealed(view.state, pos, pos)) return null;
  const hit = linkAt(view.state, pos);
  if (hit?.kind !== 'note') return null;
  return {
    rel: env.resolve(hit.ref.target),
    heading: hit.ref.heading ?? null,
    block: hit.ref.block ?? null,
  };
}

/** Previews a note when the pointer rests on a link to it, as the reader does. */
export function linkHovers(): Extension {
  let over: HTMLElement | null = null;
  const previewsIn = (view: EditorView) => view.state.facet(editorEnv).current?.previews;
  const stop = (view: EditorView) => {
    over = null;
    previewsIn(view)?.cancel();
    return false;
  };

  return EditorView.domEventHandlers({
    mouseover(event, view) {
      const element = linkElement(event.target);
      if (element === over) return false;
      const env = view.state.facet(editorEnv).current;
      if (over) env?.previews?.leave();
      over = element;
      // A button held down means a selection passing over.
      if (!element || !env?.previews || event.buttons !== 0) return false;
      const place = placeOf(view, element, env);
      if (place?.rel && isNote(place.rel)) {
        env.previews.show(element, place.rel, { heading: place.heading, block: place.block });
      }
      return false;
    },
    mouseout(event, view) {
      if (over && !over.contains(event.relatedTarget as Node | null)) {
        over = null;
        previewsIn(view)?.leave();
      }
      return false;
    },
    mousedown: (_, view) => stop(view),
    keydown: (_, view) => stop(view),
  });
}
