/**
 * One Studio window's state: the document and its history, the view, the
 * current tool and its settings, colours, and whatever the tool is doing.
 * Each window gets its own store.
 */
import { createContext, useContext } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';

import type { RGB } from '../engine/color';
import type { RenderOptions } from '../engine/composite';
import { findLayer, type Doc, type Guide, type Layer } from '../engine/document';
import {
  amend,
  canRedo,
  canUndo,
  createHistory,
  currentDoc,
  jumpTo,
  record,
  replaceCurrent,
  type History,
} from '../engine/history';
import type { FilterValues } from '../engine/filters';
import type { Point, Rect } from '../engine/pixels';
import type { StudioDialog } from './dialogs';
import type { Interaction } from './interaction';
import { defaultSettings, type Settings, type ToolId } from './tools';
import type { View } from './view';

/** A layer's pixels shown in place of its own while a tool works on them. */
export type Override = NonNullable<RenderOptions['override']>;

export interface Preview {
  override: Override | null;
  /** A whole document shown instead of the real one (dialogs, mask painting). */
  doc: Doc | null;
  /** What to repaint; null repaints everything that differs. */
  rect: Rect | null;
  /** Bumped on each update, since the pixels may change in place. */
  seq: number;
}

export interface StudioState {
  doc: Doc;
  history: History;
  /** The document as last saved or opened, to tell if there are changes. */
  saved: Doc | null;
  path: string | null;
  name: string;
  view: View;
  tool: ToolId;
  settings: Settings;
  foreground: RGB;
  background: RGB;
  interaction: Interaction | null;
  preview: Preview;
  /** A document the view has already drawn, so committing it costs nothing. */
  drawn: Doc | null;
  /** Paint into the active layer's mask instead of its pixels. */
  editMask: boolean;
  cloneSource: Point | null;
  showGuides: boolean;
  showRulers: boolean;
  /** What the window is waiting for, with the spinner up. */
  busy: string | null;
  /** A guide being dragged, not yet part of the document. */
  draftGuide: Guide | null;
  showSelection: boolean;
  status: string | null;
  /** Where the pointer is over the document, for the status bar. */
  pointer: Point | null;
  /** A Studio dialog on screen, if any. */
  dialog: StudioDialog | null;
  /** The last filter run and its settings, for Filter › Last Filter. */
  lastFilter: { id: string; values: FilterValues } | null;
}

export interface CommitOptions {
  /** Continue the current step instead of adding one, if it has this label. */
  amend?: boolean;
  /** The view already shows this document (a tool drew it while working). */
  drawn?: boolean;
}

export interface StudioActions {
  /** Makes `doc` the document, as a new history step. */
  commit: (label: string, doc: Doc, options?: CommitOptions) => void;
  /** Changes the document without a history step (active layer, guides). */
  update: (doc: Doc) => void;
  undo: () => void;
  redo: () => void;
  jump: (index: number) => void;
  /** Replaces the whole document, e.g. after opening a file. */
  load: (doc: Doc, path: string | null, name: string) => void;
  markSaved: (path: string, name: string) => void;
  setView: (view: View) => void;
  setTool: (tool: ToolId) => void;
  setSettings: <K extends keyof Settings>(key: K, patch: Partial<Settings[K]>) => void;
  setColors: (colors: { foreground?: RGB; background?: RGB }) => void;
  swapColors: () => void;
  resetColors: () => void;
  setInteraction: (interaction: Interaction | null) => void;
  showPreview: (preview: Omit<Preview, 'seq'>) => void;
  clearPreview: () => void;
  setEditMask: (editMask: boolean) => void;
  setStatus: (status: string | null) => void;
  set: (patch: Partial<StudioState>) => void;
}

export type Studio = StudioState & StudioActions;
export type StudioStore = StoreApi<Studio>;

const BLACK: RGB = { r: 0, g: 0, b: 0 };
const WHITE: RGB = { r: 255, g: 255, b: 255 };
const NO_PREVIEW: Preview = { override: null, doc: null, rect: null, seq: 0 };

export function createStudioStore(doc: Doc, path: string | null, name: string): StudioStore {
  return createStore<Studio>()((set, get) => {
    const show = (history: History, drawn: Doc | null = null): void => {
      const next = currentDoc(history);
      set({ history, doc: next, drawn, preview: { ...NO_PREVIEW, seq: get().preview.seq + 1 } });
    };
    return {
      doc,
      history: createHistory(doc, 'Open'),
      saved: doc,
      path,
      name,
      view: { zoom: 1, x: 0, y: 0 },
      tool: 'brush',
      settings: defaultSettings(),
      foreground: BLACK,
      background: WHITE,
      interaction: null,
      preview: NO_PREVIEW,
      drawn: null,
      editMask: false,
      cloneSource: null,
      showGuides: true,
      showRulers: true,
      busy: null,
      draftGuide: null,
      showSelection: true,
      status: null,
      pointer: null,
      dialog: null,
      lastFilter: null,

      commit: (label, next, options = {}) => {
        const { history } = get();
        const step = options.amend ? amend(history, label, next) : record(history, label, next);
        show(step, options.drawn ? next : null);
      },
      update: (next) => show(replaceCurrent(get().history, next)),
      undo: () => {
        const { history } = get();
        if (canUndo(history)) show(jumpTo(history, history.index - 1));
      },
      redo: () => {
        const { history } = get();
        if (canRedo(history)) show(jumpTo(history, history.index + 1));
      },
      jump: (index) => show(jumpTo(get().history, index)),
      load: (next, nextPath, nextName) => {
        set({
          doc: next,
          history: createHistory(next, 'Open'),
          saved: next,
          path: nextPath,
          name: nextName,
          interaction: null,
          editMask: false,
          cloneSource: null,
          drawn: null,
          preview: { ...NO_PREVIEW, seq: get().preview.seq + 1 },
        });
      },
      markSaved: (nextPath, nextName) => set({ saved: get().doc, path: nextPath, name: nextName }),
      setView: (view) => set({ view }),
      setTool: (tool) => set({ tool }),
      setSettings: (key, patch) =>
        set((state) => ({
          settings: { ...state.settings, [key]: { ...state.settings[key], ...patch } },
        })),
      setColors: (colors) => set(colors),
      swapColors: () =>
        set((state) => ({ foreground: state.background, background: state.foreground })),
      resetColors: () => set({ foreground: BLACK, background: WHITE }),
      setInteraction: (interaction) => set({ interaction }),
      showPreview: (preview) =>
        set((state) => ({ preview: { ...preview, seq: state.preview.seq + 1 } })),
      clearPreview: () => {
        const { preview } = get();
        if (preview.override || preview.doc)
          set({ preview: { ...NO_PREVIEW, seq: preview.seq + 1 } });
      },
      setEditMask: (editMask) => set({ editMask }),
      setStatus: (status) => set({ status }),
      set: (patch) => set(patch),
    };
  });
}

export const StudioContext = createContext<StudioStore | null>(null);

export function useStudioStore(): StudioStore {
  const store = useContext(StudioContext);
  if (!store) throw new Error('useStudio() must be used inside Studio');
  return store;
}

export function useStudio<T>(selector: (state: Studio) => T): T {
  return useStore(useStudioStore(), selector);
}

/** The layer tools act on. */
export function activeLayer(state: Pick<StudioState, 'doc'>): Layer | null {
  return findLayer(state.doc.layers, state.doc.activeId);
}

export const isDirty = (state: Pick<StudioState, 'doc' | 'saved'>): boolean =>
  state.doc !== state.saved;
