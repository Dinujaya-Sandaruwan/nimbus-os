/**
 * What can be done to a presentation, whichever button or key asks for it.
 * Each takes the window's store.
 */
import type { StoreApi } from 'zustand';

import { applyToText, formatOfText, type TextCommand, type TextFormat } from '../editor/commands';
import { emptyText } from '../model/defaults';
import { newId, nextName } from '../model/ids';
import { reflowDeck, reflowSlide, textContext } from '../model/resolve';
import { findElement, leaves, mapElements, moved, withBox } from '../model/tree';
import type {
  Deck,
  GroupElement,
  Media,
  ShapeElement,
  Slide,
  SlideElement,
  TableElement,
  TextBody,
} from '../model/types';

import {
  currentSurface,
  duplicateSlide,
  insertSlide,
  selectedElements,
  withSurface,
  type SlidesState,
} from './store';

export type Store = StoreApi<SlidesState>;

// --- Selected elements' text -------------------------------------------------

function textOfElement(element: SlideElement): TextBody | undefined {
  return element.kind === 'shape' ? element.text : undefined;
}

/** A formatting command, on what's being typed in or else on all the selected text. */
export function applyText(store: Store, command: TextCommand, label: string): void {
  const state = store.getState();
  if (state.editor) {
    state.editor.run(command);
    return;
  }
  const surface = currentSurface(state);
  const range = state.cellRange;
  state.updateElements(
    state.selection,
    (element) => {
      if (element.kind === 'table') {
        const context = textContext(state.deck, surface, {}, undefined);
        return {
          ...element,
          rows: element.rows.map((row, r) => ({
            ...row,
            cells: row.cells.map((cell, c) =>
              range?.id !== element.id || inRange(range, r, c)
                ? { ...cell, text: applyToText(cell.text, command, context) }
                : cell,
            ),
          })),
        };
      }
      if (element.kind === 'group') {
        const all = new Set([...leaves(element.children)].map((each) => each.id));
        return {
          ...element,
          children: mapElements(element.children, all, (child) => {
            if (child.kind !== 'shape') return child;
            const text = child.text ?? emptyText();
            return {
              ...child,
              text: applyToText(text, command, textContext(state.deck, surface, child, text)),
            };
          }),
        };
      }
      if (element.kind !== 'shape') return element;
      const text = element.text ?? emptyText();
      return {
        ...element,
        text: applyToText(text, command, textContext(state.deck, surface, element, text)),
      };
    },
    label,
  );
}

export function inRange(
  range: { from: [number, number]; to: [number, number] },
  r: number,
  c: number,
): boolean {
  const [r1, c1] = range.from;
  const [r2, c2] = range.to;
  return (
    r >= Math.min(r1, r2) && r <= Math.max(r1, r2) && c >= Math.min(c1, c2) && c <= Math.max(c1, c2)
  );
}

/** The format the ribbon shows: at the caret, or of the first selected text. */
export function currentFormat(state: SlidesState): TextFormat | null {
  if (state.editor) return state.editor.format();
  const surface = currentSurface(state);
  const element = state.selection[0]
    ? findElement(surface.elements, state.selection[0])
    : undefined;
  if (!element) return null;
  let target = element;
  if (target.kind === 'group')
    target = [...leaves(target.children)].find((each) => each.kind === 'shape') ?? target;
  if (target.kind === 'table') {
    const cell = target.rows[0]?.cells[0];
    return formatOfText(cell?.text, textContext(state.deck, surface, {}, cell?.text));
  }
  if (target.kind !== 'shape') return null;
  return formatOfText(textOfElement(target), textContext(state.deck, surface, target, target.text));
}

// --- Elements ----------------------------------------------------------------

/** Puts a new element on what's being edited and selects it. */
export function addElement(store: Store, element: SlideElement, label: string): void {
  const state = store.getState();
  state.editor?.finish();
  store.getState().setElements((elements) => [...elements, element], label);
  store.getState().select([element.id]);
}

export function newShape(
  store: Store,
  prst: string,
  base: string,
  box?: { x: number; y: number; w: number; h: number },
): ShapeElement {
  const state = store.getState();
  const { size } = state.deck;
  const w = box?.w ?? 192;
  const h = box?.h ?? 192 * (prst === 'rect' || prst === 'roundRect' ? 0.6 : 1);
  const line = prst === 'line' || prst.includes('Connector');
  const name = nextName(base, currentSurface(state).elements);
  return {
    id: newId(),
    kind: 'shape',
    name,
    x: box?.x ?? (size.w - w) / 2,
    y: box?.y ?? (size.h - h) / 2,
    w,
    h: line && !box ? 0 : h,
    geom: { prst },
    ...(line
      ? { connector: true, line: { fill: { type: 'solid', color: 'accent1' }, width: 1.5 } }
      : {
          fill: { type: 'solid', color: 'accent1' },
          line: { fill: { type: 'solid', color: 'accent1-25' }, width: 1 },
          text: {
            ...emptyText(),
            body: { anchor: 'ctr' as const },
            defaultColor: 'background1',
            paras: [{ runs: [], align: 'ctr' as const }],
          },
        }),
  };
}

export function newTextBox(
  store: Store,
  box?: { x: number; y: number; w: number; h: number },
): ShapeElement {
  const state = store.getState();
  const { size } = state.deck;
  const w = box?.w ?? 300;
  return {
    id: newId(),
    kind: 'shape',
    name: nextName('TextBox', currentSurface(state).elements),
    x: box?.x ?? (size.w - w) / 2,
    y: box?.y ?? size.h / 2 - 20,
    w,
    h: box?.h ?? 36,
    geom: { prst: 'rect' },
    txBox: true,
    text: { body: { autofit: 'resize', wrap: true }, paras: [{ runs: [] }] },
  };
}

export function addPicture(
  store: Store,
  bytes: Uint8Array,
  mime: string,
  ext: string,
  natural: { w: number; h: number },
  name: string,
): void {
  const state = store.getState();
  const id = newId('media');
  const media: Media = { id, mime, ext, bytes };
  const { size } = state.deck;
  // Fits the slide at most, as a picture coming in does in PowerPoint.
  const fit = Math.min(1, (size.w * 0.8) / natural.w, (size.h * 0.8) / natural.h);
  const w = natural.w * fit;
  const h = natural.h * fit;
  const element: SlideElement = {
    id: newId(),
    kind: 'picture',
    name: nextName('Picture', currentSurface(state).elements),
    descr: name,
    x: (size.w - w) / 2,
    y: (size.h - h) / 2,
    w,
    h,
    media: id,
  };
  const surface = currentSurface(state);
  state.editor?.finish();
  state.commit(
    (deck) =>
      withSurface({ ...deck, media: { ...deck.media, [id]: media } }, surface, [
        ...surface.elements,
        element,
      ]),
    'Insert Picture',
  );
  store.getState().select([element.id]);
}

export function newTable(store: Store, rows: number, cols: number): TableElement {
  const state = store.getState();
  const { size } = state.deck;
  const w = Math.min(size.w * 0.85, 120 * cols);
  const rowH = 37;
  const h = rowH * rows;
  return {
    id: newId(),
    kind: 'table',
    name: nextName('Table', currentSurface(state).elements),
    x: (size.w - w) / 2,
    y: Math.max(20, (size.h - h) / 2),
    w,
    h,
    cols: Array.from({ length: cols }, () => w / cols),
    rows: Array.from({ length: rows }, () => ({
      h: rowH,
      cells: Array.from({ length: cols }, () => ({ text: emptyText() })),
    })),
    styleId: '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}',
    firstRow: true,
    bandRow: true,
  };
}

function withoutAnimations(deck: Deck, ids: ReadonlySet<string>): Deck {
  let changed = false as boolean;
  const slides = deck.slides.map((slide) => {
    if (!slide.animations?.some((each) => ids.has(each.target))) return slide;
    changed = true;
    return { ...slide, animations: slide.animations.filter((each) => !ids.has(each.target)) };
  });
  return changed ? { ...deck, slides } : deck;
}

export function deleteSelected(store: Store): void {
  const state = store.getState();
  if (!state.selection.length) return;
  const ids = new Set(state.selection);
  // One undo for the elements and the animations going with them.
  const step = newId('delete');
  state.setElements(
    (elements) => {
      const drop = (list: SlideElement[]): SlideElement[] =>
        list
          .filter((element) => !ids.has(element.id))
          .map((element) =>
            element.kind === 'group' ? { ...element, children: drop(element.children) } : element,
          );
      return drop(elements);
    },
    'Delete',
    step,
  );
  store.getState().commit((deck) => withoutAnimations(deck, ids), 'Delete', step);
  store.getState().select([]);
}

function cloned(element: SlideElement, dx = 0, dy = 0): SlideElement {
  const base = { ...element, id: newId(), x: element.x + dx, y: element.y + dy };
  if (base.kind === 'group') base.children = base.children.map((child) => cloned(child, dx, dy));
  return base;
}

/** What's been copied: shared by the app's windows so a shape can move between decks. */
let clipboard: {
  elements: SlideElement[];
  media: Record<string, Media>;
  text: string;
  pasted: number;
} | null = null;
let slideClipboard: Slide[] | null = null;

/** The text a clipboard holds of elements, so paste can tell its own from anything newer. */
function plainTextOf(elements: readonly SlideElement[]): string {
  return [...leaves(elements)]
    .flatMap((element) =>
      element.kind === 'shape' && element.text
        ? element.text.paras.map((para) => para.runs.map((run) => run.text).join(''))
        : [],
    )
    .join('\n');
}

export function copySelected(store: Store): string | null {
  const state = store.getState();
  const elements = selectedElements(state);
  if (!elements.length) return null;
  const media: Record<string, Media> = {};
  const ids: string[] = [];
  for (const element of leaves(elements)) if (element.kind === 'picture') ids.push(element.media);
  for (const id of ids) {
    const item = state.deck.media[id];
    if (item) media[id] = item;
  }
  // A stamp marks the clipboard's text as this copy's, however little text it holds.
  const text = plainTextOf(elements) || '​';
  clipboard = { elements, media, text, pasted: 0 };
  slideClipboard = null;
  return text;
}

export function cutSelected(store: Store): string | null {
  const text = copySelected(store);
  if (text !== null) deleteSelected(store);
  return text;
}

export const hasClipboard = (): boolean => !!clipboard || !!slideClipboard;
export const clipboardText = (): string | null => clipboard?.text ?? null;

export function pasteElements(store: Store): boolean {
  if (!clipboard) return false;
  const state = store.getState();
  state.editor?.finish();
  clipboard.pasted += 1;
  const offset = clipboard.pasted * 14;
  const copies = clipboard.elements.map((element) => {
    const copy = cloned(element, offset, offset);
    // A placeholder pasted is just a shape, with its box written out.
    if (copy.ph) {
      const { ph: _ph, ownBox: _own, ...rest } = copy;
      return rest;
    }
    return copy;
  });
  const { media } = clipboard;
  store
    .getState()
    .commit((deck) => ({ ...deck, media: { ...deck.media, ...media } }), 'Paste', 'paste');
  store.getState().setElements((elements) => [...elements, ...copies], 'Paste', 'paste');
  store.getState().select(copies.map((copy) => copy.id));
  return true;
}

export function duplicateSelected(store: Store): void {
  const state = store.getState();
  const elements = selectedElements(state);
  if (!elements.length) return;
  const copies = elements.map((element) => {
    const copy = cloned(element, 14, 14);
    if (copy.ph) {
      const { ph: _ph, ownBox: _own, ...rest } = copy;
      return rest;
    }
    return copy;
  });
  state.setElements((list) => [...list, ...copies], 'Duplicate');
  store.getState().select(copies.map((copy) => copy.id));
}

export function pasteTextAsBox(store: Store, text: string): void {
  const box = newTextBox(store);
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const element: ShapeElement = {
    ...box,
    h: Math.max(36, lines.length * 26),
    ...(box.text
      ? {
          text: {
            ...box.text,
            paras: lines.map((line) => ({ runs: line ? [{ text: line }] : [] })),
          },
        }
      : {}),
  };
  addElement(store, element, 'Paste');
}

function boundsOf(elements: readonly SlideElement[]): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const x = Math.min(...elements.map((each) => each.x));
  const y = Math.min(...elements.map((each) => each.y));
  const r = Math.max(...elements.map((each) => each.x + each.w));
  const b = Math.max(...elements.map((each) => each.y + each.h));
  return { x, y, w: r - x, h: b - y };
}

export const unionBox = boundsOf;

export function groupSelected(store: Store): void {
  const state = store.getState();
  const ids = new Set(state.selection);
  if (ids.size < 2) return;
  const surface = currentSurface(state);
  const chosen = surface.elements.filter((element) => ids.has(element.id));
  if (chosen.length < 2) return;
  const box = boundsOf(chosen);
  const group: GroupElement = {
    id: newId(),
    kind: 'group',
    name: nextName('Group', surface.elements),
    ...box,
    children: chosen,
  };
  state.setElements((elements) => {
    const last = elements.reduce((at, element, index) => (ids.has(element.id) ? index : at), 0);
    const out: SlideElement[] = [];
    elements.forEach((element, index) => {
      if (!ids.has(element.id)) out.push(element);
      if (index === last) out.push(group);
    });
    return out;
  }, 'Group');
  store.getState().select([group.id]);
}

export function ungroupSelected(store: Store): void {
  const state = store.getState();
  const surface = currentSurface(state);
  const groups = surface.elements.filter(
    (element): element is GroupElement =>
      element.kind === 'group' && state.selection.includes(element.id),
  );
  if (!groups.length) return;
  const ids = new Set(groups.map((group) => group.id));
  state.setElements(
    (elements) =>
      elements.flatMap((element) =>
        ids.has(element.id) && element.kind === 'group' ? element.children : [element],
      ),
    'Ungroup',
  );
  store.getState().select(groups.flatMap((group) => group.children.map((child) => child.id)));
}

export type OrderMove = 'front' | 'forward' | 'backward' | 'back';

export function reorder(
  list: SlideElement[],
  ids: ReadonlySet<string>,
  move: OrderMove,
): SlideElement[] {
  const chosen = list.filter((element) => ids.has(element.id));
  if (!chosen.length) return list;
  const rest = list.filter((element) => !ids.has(element.id));
  if (move === 'front') return [...rest, ...chosen];
  if (move === 'back') return [...chosen, ...rest];
  const out = [...list];
  if (move === 'forward') {
    for (let i = out.length - 2; i >= 0; i--) {
      const a = out[i];
      const b = out[i + 1];
      if (a && b && ids.has(a.id) && !ids.has(b.id)) {
        out[i] = b;
        out[i + 1] = a;
      }
    }
  } else {
    for (let i = 1; i < out.length; i++) {
      const a = out[i];
      const b = out[i - 1];
      if (a && b && ids.has(a.id) && !ids.has(b.id)) {
        out[i] = b;
        out[i - 1] = a;
      }
    }
  }
  return out;
}

export function orderSelected(store: Store, move: OrderMove, label: string): void {
  const state = store.getState();
  const ids = new Set(state.selection);
  state.setElements((elements) => reorder(elements, ids, move), label);
}

export type AlignKind = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

/** Lines elements up: with each other, or a lone one with the slide. */
export function alignSelected(store: Store, kind: AlignKind): void {
  const state = store.getState();
  const elements = selectedElements(state);
  if (!elements.length) return;
  const box = elements.length === 1 ? { x: 0, y: 0, ...state.deck.size } : boundsOf(elements);
  state.updateElements(
    state.selection,
    (element) => {
      let dx = 0;
      let dy = 0;
      if (kind === 'left') dx = box.x - element.x;
      if (kind === 'center') dx = box.x + box.w / 2 - (element.x + element.w / 2);
      if (kind === 'right') dx = box.x + box.w - (element.x + element.w);
      if (kind === 'top') dy = box.y - element.y;
      if (kind === 'middle') dy = box.y + box.h / 2 - (element.y + element.h / 2);
      if (kind === 'bottom') dy = box.y + box.h - (element.y + element.h);
      return dx || dy ? moved(element, dx, dy) : element;
    },
    'Align',
  );
}

export function distributeSelected(store: Store, axis: 'x' | 'y'): void {
  const state = store.getState();
  const elements = selectedElements(state);
  if (elements.length < 3) return;
  const size = axis === 'x' ? 'w' : 'h';
  const sorted = [...elements].sort((a, b) => a[axis] - b[axis]);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return;
  const room = last[axis] + last[size] - first[axis];
  const taken = sorted.reduce((sum, each) => sum + each[size], 0);
  const gap = (room - taken) / (sorted.length - 1);
  const at = new Map<string, number>();
  let run = first[axis];
  for (const element of sorted) {
    at.set(element.id, run);
    run += element[size] + gap;
  }
  state.updateElements(
    state.selection,
    (element) => {
      const target = at.get(element.id) ?? element[axis];
      const delta = target - element[axis];
      return delta ? moved(element, axis === 'x' ? delta : 0, axis === 'y' ? delta : 0) : element;
    },
    'Distribute',
  );
}

export function nudgeSelected(store: Store, dx: number, dy: number): void {
  const state = store.getState();
  state.updateElements(state.selection, (element) => moved(element, dx, dy), 'Move', 'nudge');
}

export function rotateSelected(store: Store, by: number): void {
  const state = store.getState();
  state.updateElements(
    state.selection,
    (element) => ({ ...element, rot: ((((element.rot ?? 0) + by) % 360) + 360) % 360 }),
    'Rotate',
  );
}

export function flipSelected(store: Store, axis: 'flipH' | 'flipV'): void {
  const state = store.getState();
  state.updateElements(
    state.selection,
    (element) => ({ ...element, [axis]: !element[axis] }),
    'Flip',
  );
}

export { withBox };

// --- Slides ------------------------------------------------------------------

export function newSlide(store: Store, layoutId?: string): void {
  const state = store.getState();
  state.editor?.finish();
  let id = '';
  store.getState().commit((deck) => {
    const result = insertSlide(deck, layoutId, store.getState().currentId);
    id = result.id;
    return result.deck;
  }, 'New Slide');
  store.getState().setCurrent(id);
}

export function duplicateSlides(store: Store): void {
  const state = store.getState();
  state.editor?.finish();
  const ids = new Set(store.getState().slideIds);
  const copies: string[] = [];
  store.getState().commit(
    (deck) => ({
      ...deck,
      slides: deck.slides.flatMap((slide) => {
        if (!ids.has(slide.id)) return [slide];
        const copy = duplicateSlide(slide);
        copies.push(copy.id);
        return [slide, copy];
      }),
    }),
    'Duplicate Slide',
  );
  const last = copies[copies.length - 1];
  if (last) store.getState().setCurrent(last);
}

export function deleteSlides(store: Store): void {
  const state = store.getState();
  state.editor?.finish();
  const ids = new Set(store.getState().slideIds);
  const { deck, currentId } = store.getState();
  if (ids.size >= deck.slides.length) return;
  const at = deck.slides.findIndex((slide) => slide.id === currentId);
  const left = deck.slides.filter((slide) => !ids.has(slide.id));
  const next = left[Math.min(at, left.length - 1)];
  store.getState().commit(() => ({ ...deck, slides: left }), 'Delete Slide');
  if (next) store.getState().setCurrent(next.id);
}

/** Moves the selected slides so they come before the slide now at `to`. */
export function moveSlides(store: Store, to: number): void {
  const state = store.getState();
  const ids = new Set(state.slideIds);
  state.commit((deck) => {
    const moving = deck.slides.filter((slide) => ids.has(slide.id));
    const before = deck.slides.slice(0, to).filter((slide) => !ids.has(slide.id));
    const after = deck.slides.slice(to).filter((slide) => !ids.has(slide.id));
    const slides = [...before, ...moving, ...after];
    return slides.every((slide, index) => slide === deck.slides[index])
      ? deck
      : { ...deck, slides };
  }, 'Move Slide');
}

export function toggleHidden(store: Store): void {
  const state = store.getState();
  const ids = new Set(state.slideIds);
  const current = state.deck.slides.find((slide) => slide.id === state.currentId);
  const hide = !current?.hidden;
  state.commit(
    (deck) => ({
      ...deck,
      slides: deck.slides.map((slide) => {
        if (!ids.has(slide.id)) return slide;
        const { hidden: _hidden, ...rest } = slide;
        return hide ? { ...rest, hidden: true } : rest;
      }),
    }),
    hide ? 'Hide Slide' : 'Show Slide',
  );
}

/** Puts slides on a layout: placeholders are matched up, new ones come in empty, empties go. */
export function applyLayout(store: Store, layoutId: string): void {
  const state = store.getState();
  state.editor?.finish();
  const ids = new Set(store.getState().slideIds);
  store.getState().commit((deck) => {
    const layout = deck.layouts.find((each) => each.id === layoutId);
    if (!layout) return deck;
    return {
      ...deck,
      slides: deck.slides.map((slide) => {
        if (!ids.has(slide.id)) return slide;
        return reflowSlide(deck, relayout(slide, layout));
      }),
    };
  }, 'Layout');
}

function relayout(slide: Slide, layout: Deck['layouts'][number]): Slide {
  const wanted = layout.elements.filter(
    (element) => element.ph && !['dt', 'ftr', 'sldNum'].includes(element.ph.type),
  );
  const free = [...slide.elements];
  const elements: SlideElement[] = [];
  const kept = new Set<string>();
  const titleLike = (type: string | undefined) => type === 'title' || type === 'ctrTitle';
  for (const target of wanted) {
    if (!target.ph) continue;
    const found = free.find(
      (element) =>
        element.ph &&
        !kept.has(element.id) &&
        (titleLike(element.ph.type) ? titleLike(target.ph?.type) : !titleLike(target.ph?.type)),
    );
    if (found?.ph) {
      kept.add(found.id);
      const { ownBox: _own, ...rest } = found;
      elements.push({
        ...rest,
        ph: target.ph,
        x: target.x,
        y: target.y,
        w: target.w,
        h: target.h,
      });
    } else {
      const shape: ShapeElement = {
        id: newId(),
        kind: 'shape',
        name: target.name,
        x: target.x,
        y: target.y,
        w: target.w,
        h: target.h,
        geom: { prst: 'rect' },
        ph: target.ph,
        text: emptyText(),
      };
      elements.push(shape);
    }
  }
  for (const element of slide.elements) {
    if (kept.has(element.id)) continue;
    // A placeholder with something in it stays, as a loose shape, rather than lose its text.
    if (element.ph) {
      const empty =
        element.kind === 'shape' &&
        (element.text?.paras ?? []).every((para) => para.runs.every((run) => !run.text));
      if (empty || ['dt', 'ftr', 'sldNum'].includes(element.ph.type)) continue;
      const { ph: _ph, ownBox: _own, ...rest } = element;
      elements.push(rest);
      continue;
    }
    elements.push(element);
  }
  return { ...slide, layoutId: layout.id, elements };
}

/** Reset Slide: its placeholders return to where the layout has them, and its own background goes. */
export function resetSlides(store: Store): void {
  const state = store.getState();
  const ids = new Set(state.slideIds);
  state.commit(
    (deck) =>
      reflowDeck({
        ...deck,
        slides: deck.slides.map((slide) => {
          if (!ids.has(slide.id)) return slide;
          const { bg: _bg, ...rest } = slide;
          return {
            ...rest,
            elements: slide.elements.map((element) => {
              if (!element.ph) return element;
              const { ownBox: _own, ...others } = element;
              return others;
            }),
          };
        }),
      }),
    'Reset Slide',
  );
}

export function setSlides(
  store: Store,
  change: (slide: Slide) => Slide,
  label: string,
  all = false,
): void {
  const state = store.getState();
  const ids = new Set(state.slideIds);
  state.commit(
    (deck) => ({
      ...deck,
      slides: deck.slides.map((slide) => (all || ids.has(slide.id) ? change(slide) : slide)),
    }),
    label,
  );
}

export function copySlides(store: Store): void {
  const state = store.getState();
  const ids = new Set(state.slideIds);
  slideClipboard = state.deck.slides.filter((slide) => ids.has(slide.id));
  clipboard = null;
}

export function pasteSlides(store: Store): boolean {
  if (!slideClipboard) return false;
  const state = store.getState();
  const after = state.deck.slides.findIndex((slide) => slide.id === state.currentId);
  const copies = slideClipboard.map(duplicateSlide);
  state.commit((deck) => {
    const slides = [...deck.slides];
    slides.splice(after + 1, 0, ...copies);
    return { ...deck, slides };
  }, 'Paste Slide');
  const last = copies[copies.length - 1];
  if (last) store.getState().setCurrent(last.id);
  return true;
}

export function selectAll(store: Store): void {
  const state = store.getState();
  state.select(currentSurface(state).elements.map((element) => element.id));
}
