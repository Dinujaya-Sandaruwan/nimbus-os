/**
 * One window's presentation: the deck, its undo history, what's selected
 * and how it's being looked at.
 */
import { createContext, useContext } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';

import type { TextCommand, TextFormat } from '../editor/commands';
import { blankDeck, slideFromLayout } from '../model/defaults';
import { newId } from '../model/ids';
import { isMaster, reflowDeck, reflowSlide } from '../model/resolve';
import { findElement, mapElements } from '../model/tree';
import type { Deck, Layout, Master, Slide, SlideElement, Surface } from '../model/types';

import { emptyHistory, record, redo, undo, type History } from './history';

export type ViewMode = 'normal' | 'sorter' | 'master';

export interface EditingTarget {
  id: string;
  /** Row and column, when it's a table's cell. */
  cell?: [number, number];
}

/** What the ribbon drives while a text box is being typed into. */
export interface TextEditorApi {
  undo: () => boolean;
  redo: () => boolean;
  canUndo: () => boolean;
  canRedo: () => boolean;
  /** Writes the text back and stops editing. */
  finish: () => void;
  focus: () => void;
  run: (command: TextCommand) => void;
  format: () => TextFormat;
}

export type CropState = { id: string } | null;

export interface ShowState {
  from: number;
  presenter: boolean;
  /** Plays one slide's transition and animations in place, for checking them. */
  preview?: boolean;
}

export type BackstagePage = 'home' | 'new' | 'open' | 'info' | 'saveAs' | 'export' | 'print';

/** A shape waiting to be drawn with the next drag on the canvas. */
export interface Drawing {
  prst: string;
  name: string;
  head?: boolean;
  tail?: boolean;
  textBox?: boolean;
}

export interface SlidesState {
  deck: Deck;
  saved: Deck;
  history: History;
  /** The file it's been opened from or saved to. */
  path: string | null;
  name: string;
  /** Slide selected in the panel, the last being the one on the canvas. */
  slideIds: string[];
  currentId: string;
  /** In Slide Master view, the master or layout being edited. */
  masterSurfaceId: string | null;
  view: ViewMode;
  selection: string[];
  editing: EditingTarget | null;
  editor: TextEditorApi | null;
  /** Bumped by every change of the caret, so format buttons redraw. */
  caretTick: number;
  crop: CropState;
  /** A number, or `fit` to fit the window. */
  zoom: number | 'fit';
  fitScale: number;
  showNotes: boolean;
  pane: string | null;
  /** The dialog on show, by the name the app's dialog host knows it by. */
  dialog: string | null;
  show: ShowState | null;
  backstage: BackstagePage | null;
  /** Which part of the window the keys go to. */
  region: 'canvas' | 'panel';
  drawing: Drawing | null;
  /** Elements' cells selected by dragging across a table. */
  cellRange: { id: string; from: [number, number]; to: [number, number] } | null;
  notice: string | null;

  /** Makes a change that can be undone. */
  commit: (change: (deck: Deck) => Deck, label: string, coalesce?: string) => void;
  /** Changes elements on what's being edited. */
  updateElements: (
    ids: readonly string[],
    change: (element: SlideElement) => SlideElement,
    label: string,
    coalesce?: string,
  ) => void;
  setElements: (
    change: (elements: SlideElement[]) => SlideElement[],
    label: string,
    coalesce?: string,
  ) => void;
  undo: () => void;
  redo: () => void;
  markSaved: (path: string, name: string) => void;
  replaceDeck: (deck: Deck, path: string | null, name: string) => void;
  select: (ids: string[]) => void;
  setEditing: (target: EditingTarget | null) => void;
  setCurrent: (id: string, extend?: 'add' | 'range') => void;
  setView: (view: ViewMode) => void;
  setMasterSurface: (id: string) => void;
  setZoom: (zoom: number | 'fit') => void;
  setFitScale: (scale: number) => void;
  set: (partial: Partial<SlidesState>) => void;
}

export function currentSurface(
  state: Pick<SlidesState, 'deck' | 'view' | 'masterSurfaceId' | 'currentId'>,
): Surface {
  const { deck } = state;
  if (state.view === 'master') {
    const id = state.masterSurfaceId;
    const found =
      deck.layouts.find((layout) => layout.id === id) ??
      deck.masters.find((master) => master.id === id) ??
      deck.masters[0];
    if (found) return found;
  }
  const slide = deck.slides.find((each) => each.id === state.currentId) ?? deck.slides[0];
  if (slide) return slide;
  const master = deck.masters[0];
  if (!master) throw new Error('A presentation needs a slide master.');
  return master;
}

/** A surface with new elements, wherever in the deck it lives. */
export function withSurface(deck: Deck, surface: Surface, elements: SlideElement[]): Deck {
  if (isMaster(surface)) {
    const next = {
      ...deck,
      masters: deck.masters.map((each): Master =>
        each.id === surface.id ? { ...each, elements } : each,
      ),
    };
    return reflowDeck(next);
  }
  if ('masterId' in surface) {
    const next = {
      ...deck,
      layouts: deck.layouts.map((each): Layout =>
        each.id === surface.id ? { ...each, elements } : each,
      ),
    };
    return reflowDeck(next);
  }
  return {
    ...deck,
    slides: deck.slides.map((each): Slide =>
      each.id === surface.id ? { ...each, elements } : each,
    ),
  };
}

export const isDirty = (state: Pick<SlidesState, 'deck' | 'saved'>): boolean =>
  state.deck !== state.saved;

export function selectedElements(state: SlidesState): SlideElement[] {
  const surface = currentSurface(state);
  return state.selection.flatMap((id) => findElement(surface.elements, id) ?? []);
}

/** A group a child of which has been changed grows or shrinks to go round its children. */
function refitGroups(
  before: readonly SlideElement[],
  after: SlideElement[],
  ids: ReadonlySet<string>,
): SlideElement[] {
  if (after === before) return after;
  return after.map((element, index) => {
    if (element.kind !== 'group' || ids.has(element.id) || element === before[index])
      return element;
    const old = before[index];
    const children =
      old?.kind === 'group' ? refitGroups(old.children, element.children, ids) : element.children;
    const x = Math.min(...children.map((each) => each.x));
    const y = Math.min(...children.map((each) => each.y));
    const w = Math.max(...children.map((each) => each.x + each.w)) - x;
    const h = Math.max(...children.map((each) => each.y + each.h)) - y;
    return { ...element, children, x, y, w, h };
  });
}

/** Runs through a deck after a change: there's always a slide to look at. */
function keepCurrent(state: SlidesState, deck: Deck): Partial<SlidesState> {
  const has = deck.slides.some((slide) => slide.id === state.currentId);
  const currentId = has ? state.currentId : (deck.slides[0]?.id ?? '');
  const slideIds = state.slideIds.filter((id) => deck.slides.some((slide) => slide.id === id));
  return { currentId, slideIds: slideIds.length ? slideIds : [currentId] };
}

export interface StoreInit {
  deck?: Deck;
  path?: string | null;
  name?: string;
  backstage?: BackstagePage | null;
  notice?: string | null;
}

export function createSlidesStore(init: StoreInit = {}): StoreApi<SlidesState> {
  const deck = init.deck ?? blankDeck();
  const firstId = deck.slides[0]?.id ?? '';
  return createStore<SlidesState>((set, get) => ({
    deck,
    saved: deck,
    history: emptyHistory(),
    path: init.path ?? null,
    name: init.name ?? 'Presentation1',
    slideIds: [firstId],
    currentId: firstId,
    masterSurfaceId: null,
    view: 'normal',
    selection: [],
    editing: null,
    editor: null,
    caretTick: 0,
    crop: null,
    zoom: 'fit',
    fitScale: 1,
    showNotes: false,
    pane: null,
    dialog: null,
    show: null,
    backstage: init.backstage ?? null,
    region: 'canvas',
    drawing: null,
    cellRange: null,
    notice: init.notice ?? null,

    commit: (change, label, coalesce) => {
      const state = get();
      const next = change(state.deck);
      if (next === state.deck) return;
      set({
        deck: next,
        history: record(state.history, state.deck, label, coalesce ?? null),
        ...keepCurrent(state, next),
      });
    },
    updateElements: (ids, change, label, coalesce) => {
      const set2 = new Set(ids);
      get().setElements(
        (elements) => refitGroups(elements, mapElements(elements, set2, change), set2),
        label,
        coalesce,
      );
    },
    setElements: (change, label, coalesce) => {
      get().commit(
        (deck2) => {
          const surface = currentSurface({ ...get(), deck: deck2 });
          const elements = change(surface.elements);
          if (elements === surface.elements) return deck2;
          return withSurface(deck2, surface, elements);
        },
        label,
        coalesce,
      );
    },
    undo: () => {
      const state = get();
      const result = undo(state.history, state.deck);
      if (!result) return;
      set({
        deck: result.deck,
        history: result.history,
        selection: [],
        ...keepCurrent(state, result.deck),
      });
    },
    redo: () => {
      const state = get();
      const result = redo(state.history, state.deck);
      if (!result) return;
      set({
        deck: result.deck,
        history: result.history,
        selection: [],
        ...keepCurrent(state, result.deck),
      });
    },
    markSaved: (path, name) =>
      set((state) => ({
        path,
        name,
        saved: state.deck,
        history: { ...state.history, coalesce: null },
      })),
    replaceDeck: (next, path, name) => {
      const first = next.slides[0]?.id ?? '';
      set({
        deck: next,
        saved: next,
        history: emptyHistory(),
        path,
        name,
        currentId: first,
        slideIds: [first],
        selection: [],
        editing: null,
        view: 'normal',
        masterSurfaceId: null,
      });
    },
    select: (ids) => set({ selection: ids, cellRange: null, crop: null }),
    setEditing: (target) =>
      set({
        editing: target,
        history: { ...get().history, coalesce: null },
        ...(target ? { crop: null } : { editor: null }),
      }),
    setCurrent: (id, extend) => {
      const state = get();
      state.editor?.finish();
      if (extend === 'add') {
        const has = state.slideIds.includes(id);
        const slideIds =
          has && state.slideIds.length > 1
            ? state.slideIds.filter((each) => each !== id)
            : [...state.slideIds.filter((each) => each !== id), id];
        set({
          slideIds,
          currentId: slideIds[slideIds.length - 1] ?? id,
          selection: [],
          editing: null,
          crop: null,
          cellRange: null,
        });
        return;
      }
      if (extend === 'range') {
        const order = get().deck.slides.map((slide) => slide.id);
        const a = order.indexOf(state.currentId);
        const b = order.indexOf(id);
        const [from, to] = a < b ? [a, b] : [b, a];
        set({ slideIds: [...order.slice(from, to + 1).filter((each) => each !== id), id] });
        return;
      }
      set({
        currentId: id,
        slideIds: [id],
        selection: [],
        editing: null,
        crop: null,
        cellRange: null,
      });
    },
    setView: (view) => {
      get().editor?.finish();
      const state = get();
      const slide = state.deck.slides.find((each) => each.id === state.currentId);
      const layoutId = slide?.layoutId ?? state.deck.layouts[0]?.id ?? null;
      set({
        view,
        selection: [],
        editing: null,
        crop: null,
        cellRange: null,
        ...(view === 'master' ? { masterSurfaceId: layoutId } : {}),
      });
    },
    setMasterSurface: (id) => {
      get().editor?.finish();
      set({ masterSurfaceId: id, selection: [], editing: null, crop: null, cellRange: null });
    },
    setZoom: (zoom) => set({ zoom }),
    setFitScale: (fitScale) => set({ fitScale }),
    set: (partial) => set(partial),
  }));
}

export const SlidesContext = createContext<StoreApi<SlidesState> | null>(null);

export function useSlidesApi(): StoreApi<SlidesState> {
  const store = useContext(SlidesContext);
  if (!store) throw new Error('Slides components need a SlidesContext.');
  return store;
}

export function useSlides<T>(selector: (state: SlidesState) => T): T {
  return useStore(useSlidesApi(), selector);
}

/** A new slide on the layout, after `afterId`. */
export function insertSlide(
  deck: Deck,
  layoutId: string | undefined,
  afterId: string,
): { deck: Deck; id: string } {
  const after = deck.slides.findIndex((slide) => slide.id === afterId);
  const before = deck.slides[after];
  const layoutOfNext =
    deck.layouts.find((layout) => layout.id === layoutId) ??
    (before &&
      deck.layouts.find((layout) => layout.id === before.layoutId && layout.type !== 'title')) ??
    deck.layouts.find((layout) => layout.type === 'obj') ??
    deck.layouts[0];
  if (!layoutOfNext) throw new Error('A presentation needs a layout.');
  const slide = slideFromLayout(layoutOfNext);
  const slides = [...deck.slides];
  slides.splice(after + 1, 0, reflowSlide(deck, slide));
  return { deck: { ...deck, slides }, id: slide.id };
}

/** A copy that shares nothing but its pictures, and has new ids. */
export function duplicateSlide(slide: Slide): Slide {
  const ids = new Map<string, string>();
  const copy = (element: SlideElement): SlideElement => {
    const id = newId();
    ids.set(element.id, id);
    return element.kind === 'group'
      ? { ...element, id, children: element.children.map(copy) }
      : { ...element, id };
  };
  const elements = slide.elements.map(copy);
  return {
    ...slide,
    id: newId('s'),
    elements,
    ...(slide.animations
      ? {
          animations: slide.animations.flatMap((animation) => {
            const target = ids.get(animation.target);
            return target ? [{ ...animation, id: newId('a'), target }] : [];
          }),
        }
      : {}),
  };
}
