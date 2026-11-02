import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, type Command, type Plugin, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { createContext, useContext } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';

/**
 * One Writer window's state: the ProseMirror editor state, the file it
 * came from, and what the window shows around it. The EditorView lives
 * here too, so the ribbon can run commands against it.
 */

export type RibbonTab =
  | 'picture-format'
  | 'home'
  | 'insert'
  | 'design'
  | 'layout'
  | 'references'
  | 'review'
  | 'view'
  | 'help'
  | 'header-footer'
  | 'shape-format'
  | 'equation'
  | 'table-design'
  | 'table-layout';

/** The File tab's pages, shown full-window in its backstage. */
export type BackstagePage = 'home' | 'new' | 'open' | 'info' | 'print' | 'export';

export type ViewMode = 'print' | 'read' | 'web' | 'outline' | 'draft';

/** A zoom kept fitted to the window as it's resized: the page's width, or the whole page. */
export type ZoomFit = 'width' | 'page';

export interface WriterState {
  editor: EditorState;
  view: EditorView | null;
  /** The file on disk, or null for a document never saved. */
  path: string | null;
  name: string;
  /** The document as last opened or saved, to tell whether it has changed. */
  saved: PMNode;
  tab: RibbonTab;
  /** The File tab's page, covering the window while it's open. */
  backstage: BackstagePage | null;
  ribbonCollapsed: boolean;
  mode: ViewMode;
  /** Zoom as a fraction, 1 for 100%. */
  zoom: number;
  /** What the zoom is kept fitted to, until it's zoomed by hand. */
  zoomFit: ZoomFit | null;
  ruler: boolean;
  navigation: boolean;
  /** Pages laid out, and the page holding the cursor, from 1. */
  pageCount: number;
  currentPage: number;
  /**
   * The colour each colour split button (Font Color, Highlight, Shading)
   * applies when clicked: the last one picked from it, by button.
   */
  swatches: Readonly<Record<string, string>>;
  /** The dialog showing over the window, by the name the app knows it by. */
  dialog: string | null;
  /** What the dialog is about when it isn't the selection, such as the style Rename renames. */
  dialogTarget: string | null;
  /** Counts each time a dialog is opened, so a modeless one opened again starts afresh. */
  dialogShown: number;
  /** The task pane docked at the window's right, such as Styles, by name. */
  pane: string | null;
  /** What the pane was shown for, such as the words Help was asked about. */
  paneTarget: string | null;
  /** Counts each time a pane is shown, so a pane shown again can take the focus again. */
  paneShown: number;
  /**
   * The header or footer being typed in, when one is. Commands, dialogs
   * and the ribbon act on it instead of the body until it's closed.
   */
  story: EditorView | null;
  /** Which story is open, as the feature that opens it names it, e.g. "headers:3". */
  storyName: string | null;
  /** The story's state, kept here so the ribbon redraws as it changes. */
  storyState: EditorState | null;
  /** What's being done to the window's file, as "Saving…", while it is. */
  busy: string | null;
}

export interface WriterActions {
  attach: (view: EditorView | null) => void;
  /** Applies a transaction from the view or a command. */
  apply: (tr: Transaction) => void;
  /** Applies a transaction to the story being typed in. */
  applyStory: (tr: Transaction) => void;
  /** Runs a command against the editor and returns focus to the text. */
  run: (command: Command, focus?: boolean) => boolean;
  /**
   * Runs a command against the body even while a header or footer is being
   * typed in, for what belongs to the whole document (its page setup,
   * theme, headers and footers), so it's one step to undo there.
   */
  runBody: (command: Command, focus?: boolean) => boolean;
  /** Replaces the whole document, as opening a file does. */
  load: (doc: PMNode, path: string | null, name: string) => void;
  markSaved: (path: string, name: string) => void;
  set: (patch: Partial<WriterState>) => void;
}

export type Writer = WriterState & WriterActions;
export type WriterStore = StoreApi<Writer>;

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 5;

export function createWriterStore(
  doc: PMNode,
  plugins: Plugin[],
  path: string | null,
  name: string,
): WriterStore {
  return createStore<Writer>()((set, get) => ({
    editor: EditorState.create({ doc, plugins }),
    view: null,
    path,
    name,
    saved: doc,
    tab: 'home',
    backstage: null,
    ribbonCollapsed: false,
    mode: 'print',
    zoom: 1,
    zoomFit: null,
    ruler: false,
    navigation: false,
    pageCount: 1,
    currentPage: 1,
    swatches: {},
    dialog: null,
    dialogTarget: null,
    dialogShown: 0,
    pane: null,
    paneTarget: null,
    paneShown: 0,
    story: null,
    storyName: null,
    storyState: null,
    busy: null,

    attach: (view) => set({ view }),
    apply: (tr) => {
      const { view, editor } = get();
      const next = (view?.state ?? editor).apply(tr);
      view?.updateState(next);
      set({ editor: next, ...opened(tr, get()) });
    },
    applyStory: (tr) => {
      const { story } = get();
      if (!story) return;
      const next = story.state.apply(tr);
      story.updateState(next);
      set({ storyState: next, ...opened(tr, get()) });
    },
    run: (command, focus = true) => {
      const { view, editor, apply, story } = get();
      const done = story
        ? command(story.state, (tr) => story.dispatch(tr), story)
        : command(view?.state ?? editor, apply, view ?? undefined);
      if (focus) (story ?? view)?.focus();
      return done;
    },
    runBody: (command, focus = true) => {
      const { editor, apply } = get();
      const done = command(editor, apply);
      const { story, view } = get();
      if (focus) (story ?? view)?.focus();
      return done;
    },
    load: (next, nextPath, nextName) => {
      const editor = EditorState.create({ doc: next, plugins: get().editor.plugins });
      get().view?.updateState(editor);
      set({ editor, saved: next, path: nextPath, name: nextName });
    },
    markSaved: (nextPath, nextName) =>
      set((state) => ({ saved: state.editor.doc, path: nextPath, name: nextName })),
    set: (patch) => set(patch),
  }));
}

const DIALOG = 'writer-dialog';
const PANE = 'writer-pane';
const STORY = 'writer-story';

/** The dialog, pane or story a transaction opens, if it carries one. */
function opened(tr: Transaction, state: WriterState): Partial<WriterState> {
  const dialog = tr.getMeta(DIALOG) as { name: string; target: string | null } | undefined;
  const pane = tr.getMeta(PANE) as
    { name: string; toggle: boolean; target: string | null } | undefined;
  const story = tr.getMeta(STORY) as string | undefined;
  const hide = pane?.toggle && state.pane === pane.name;
  return {
    ...(dialog && {
      dialog: dialog.name,
      dialogTarget: dialog.target,
      dialogShown: state.dialogShown + 1,
    }),
    ...(pane &&
      (hide
        ? { pane: null }
        : { pane: pane.name, paneTarget: pane.target, paneShown: state.paneShown + 1 })),
    ...(story !== undefined && { storyName: story }),
  };
}

/**
 * Opens a story to type in once `tr` applies, so a command can open what
 * it made, as Insert Footnote opens the new note.
 */
export const openingStory = (tr: Transaction, name: string): Transaction => tr.setMeta(STORY, name);

/**
 * Opens a dialog from a command, so a keymap can bind one as Word binds
 * Ctrl+D to Font. The transaction changes nothing but carries the name,
 * and what the dialog is for when that isn't the selection.
 */
export const openDialog =
  (name: string, target: string | null = null): Command =>
  (state, dispatch) => {
    dispatch?.(state.tr.setMeta(DIALOG, { name, target }).setMeta('addToHistory', false));
    return true;
  };

/** Shows a task pane, or closes it when it is showing, as Word's pane shortcuts do. */
export const togglePane =
  (name: string): Command =>
  (state, dispatch) => {
    dispatch?.(
      state.tr.setMeta(PANE, { name, toggle: true, target: null }).setMeta('addToHistory', false),
    );
    return true;
  };

/**
 * Shows a task pane afresh even when it is showing, as Apply Styles'
 * shortcut does, and what for when that isn't the selection.
 */
export const showPane =
  (name: string, target: string | null = null): Command =>
  (state, dispatch) => {
    dispatch?.(
      state.tr.setMeta(PANE, { name, toggle: false, target }).setMeta('addToHistory', false),
    );
    return true;
  };

/** The state commands act on: the story being typed in, else the body. */
export const activeEditor = (state: Writer): EditorState => state.storyState ?? state.editor;

/** The view typing goes to: the story being typed in, else the body. */
export const activeView = (state: Writer): EditorView | null => state.story ?? state.view;

export const isDirty = (state: Pick<WriterState, 'editor' | 'saved'>): boolean =>
  !state.editor.doc.eq(state.saved);

export const WriterContext = createContext<WriterStore | null>(null);

export function useWriterStore(): WriterStore {
  const store = useContext(WriterContext);
  if (!store) throw new Error('useWriter() must be used inside Writer');
  return store;
}

export function useWriter<T>(selector: (state: Writer) => T): T {
  return useStore(useWriterStore(), selector);
}

/** Remembers the colour picked from a split button, which its click then applies. */
export function useSwatch(button: string, fallback: string): [string, (color: string) => void] {
  const swatches = useWriter((state) => state.swatches);
  const set = useWriter((state) => state.set);
  return [
    swatches[button] ?? fallback,
    (color) => set({ swatches: { ...swatches, [button]: color } }),
  ];
}
