import { closeHistory } from 'prosemirror-history';
import {
  Plugin,
  PluginKey,
  TextSelection,
  type Command,
  type EditorState,
} from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

import type { BoxAttrs } from '../../shared/model/box';
import { PX_PER_PT } from '../../shared/model/units';

import { blockAt, blockOrigin, pxToPoints, settleBox, topBlocks, viewScale } from './landing';
import { anchorPos, newTextBox } from './textBox';

/**
 * Insert ▸ Text Box ▸ Draw Text Box: the pointer turns to a crosshair and
 * a box is drawn on the page, in front of the text, as Word draws one.
 */

const drawKey = new PluginKey<boolean>('drawTextBox');

/** How far the pointer goes before a press draws rather than clicks, in pixels. */
const DRAG_START = 3;
/** The size of a box put in with a click rather than drawn, an inch square. */
const CLICK_SIZE = 72;

const round = (value: number) => Math.round(value * 100) / 100;

export const isDrawing = (state: EditorState): boolean => drawKey.getState(state) ?? false;

/** Turns the pointer to a crosshair to draw a box; not inside a text box. */
export const startDrawing: Command = (state, dispatch) => {
  if (anchorPos(state) === null) return false;
  dispatch?.(state.tr.setMeta(drawKey, true));
  return true;
};

/** Escape while drawing puts the pointer back. */
export const stopDrawing: Command = (state, dispatch) => {
  if (!isDrawing(state)) return false;
  dispatch?.(state.tr.setMeta(drawKey, false));
  return true;
};

/**
 * Puts in a drawn box before the top-level block at `anchor`, empty with
 * the cursor in it to type, and ends drawing.
 */
export function insertDrawnBox(anchor: number, attrs: Partial<BoxAttrs>): Command {
  return (state, dispatch) => {
    if (state.doc.resolve(anchor).depth !== 0) return false;
    if (dispatch) {
      const node = newTextBox(state, { wrap: 'front', ...attrs }, []);
      const tr = state.tr.insert(anchor, node).setMeta(drawKey, false);
      dispatch(tr.setSelection(TextSelection.create(tr.doc, anchor + 2)).scrollIntoView());
    }
    return true;
  };
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Puts in the box drawn over `rect`, anchored to the block at its top,
 * as one undo step apart from the typing that follows.
 */
function drop(view: EditorView, rect: Rect, scale: number): void {
  const block = blockAt(topBlocks(view), rect.top);
  if (!block) return;
  const toPt = (px: number) => round(pxToPoints(px, scale));
  const attrs = {
    x: toPt(rect.left - view.dom.getBoundingClientRect().left),
    y: toPt(rect.top - blockOrigin(block.el, scale)),
    width: toPt(rect.width),
    height: toPt(rect.height),
  };
  if (!insertDrawnBox(block.pos, attrs)(view.state, view.dispatch)) return;
  settleBox(view, block.pos, rect.top, scale);
  view.dispatch(closeHistory(view.state.tr));
}

/** Follows the pointer from `event`, drawing the box's outline, and puts it in. */
function draw(view: EditorView, event: PointerEvent): void {
  const scale = viewScale(view);
  const start = { x: event.clientX, y: event.clientY };
  const ghost = document.createElement('div');
  ghost.className = 'w-draw-ghost';
  document.body.append(ghost);
  const rectTo = (e: PointerEvent): Rect => ({
    left: Math.min(start.x, e.clientX),
    top: Math.min(start.y, e.clientY),
    width: Math.abs(e.clientX - start.x),
    height: Math.abs(e.clientY - start.y),
  });
  const show = (e: PointerEvent) => {
    const { left, top, width, height } = rectTo(e);
    Object.assign(ghost.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
  };
  const target = view.dom;
  const up = (e: PointerEvent) => {
    target.removeEventListener('pointermove', show);
    target.removeEventListener('pointerup', up);
    target.removeEventListener('pointercancel', up);
    ghost.remove();
    if (e.type === 'pointercancel') return;
    let rect = rectTo(e);
    if (rect.width < DRAG_START && rect.height < DRAG_START) {
      const size = CLICK_SIZE * PX_PER_PT * scale;
      rect = { left: start.x, top: start.y, width: size, height: size };
    }
    drop(view, rect, scale);
    view.focus();
  };
  show(event);
  target.setPointerCapture(event.pointerId);
  target.addEventListener('pointermove', show);
  target.addEventListener('pointerup', up);
  target.addEventListener('pointercancel', up);
}

/** Whether Draw Text Box is on, and the drawing itself. */
export function drawTextBoxPlugin(): Plugin {
  return new Plugin({
    key: drawKey,
    state: {
      init: () => false,
      apply: (tr, drawing) => {
        const meta: unknown = tr.getMeta(drawKey);
        return typeof meta === 'boolean' ? meta : drawing;
      },
    },
    props: {
      attributes: (state): Record<string, string> =>
        isDrawing(state) ? { class: 'w-drawing' } : {},
      handleDOMEvents: {
        pointerdown: (view, event) => {
          if (!isDrawing(view.state) || event.button !== 0) return false;
          event.preventDefault();
          draw(view, event);
          return true;
        },
        mousedown: (view, event) => {
          if (!isDrawing(view.state)) return false;
          event.preventDefault();
          return true;
        },
      },
    },
  });
}
