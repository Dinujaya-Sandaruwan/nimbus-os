import { createContext, useContext } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';

import { Engine } from '../engine/engine';
import { frozenSize, scrollStart, sheetAxes, shownInSplit } from '../layout/axes';
import { sheetById, type Workbook } from '../model/workbook';
import type { ChartPart } from '../model/charts';
import { canSelect, type CellLock } from '../model/protection';
import type { Sheet } from '../model/sheet';

import type { EditState, EntryCheck, EntryFollower } from './edit';
import { guardingTx, Protected, sayProtected } from './guard';
import type { Shifter } from './shifting';
import { Revisions } from './revisions';
import { cellSelection, clampCell, type Selection } from './selection';
import { History, recordingTx, redoSteps, undoSteps, type Mark } from './history';
import { createTx, touchChanges, type Step, type Tx } from './tx';

/**
 * One Sheets window's state: the workbook (inside its calculation engine),
 * what's selected and being typed, and what the window shows around it.
 *
 * Every change to the workbook goes through `transact`, which redraws
 * what changed, marks the file edited and records how to undo it (see
 * history.ts). The grid doesn't watch the workbook itself: it watches
 * `revision`, which bumps once per change, and each row asks `revisions`
 * whether it's the one that changed.
 */

export type RibbonTab =
  | 'home'
  | 'insert'
  | 'page-layout'
  | 'formulas'
  | 'data'
  | 'review'
  | 'view'
  | 'help'
  | 'table-design'
  | 'pivot-analyze'
  | 'pivot-design'
  | 'chart-design'
  | 'chart-format';

/** Where a sheet is scrolled to, in pixels past its frozen rows and columns. */
export interface Scroll {
  x: number;
  y: number;
}

/** A chart picked on the sheet showing, in place of cells, and the part of it picked. */
export interface DrawingSelection {
  sheetId: number;
  id: number;
  part: ChartPart | null;
}

/** What each sheet remembers while another one is showing. */
export interface SheetView {
  selection: Selection;
  scroll: Scroll;
}

export interface SheetsState {
  engine: Engine;
  /** Counts changes to the workbook, for views to redraw; see `revisions` for what changed. */
  revision: number;
  revisions: Revisions;
  /** The id of the sheet showing. */
  activeSheet: number;
  /** What is selected on the sheet showing. */
  selection: Selection;
  /** A chart picked over the cells, or null; selecting cells or another sheet lets go of it. */
  drawing: DrawingSelection | null;
  scroll: Scroll;
  /** Other sheets' selection and scroll, by sheet id, for when they show again. */
  views: Readonly<Record<number, SheetView>>;
  /** The size of the grid's cell area, as it last reported it. */
  viewport: { width: number; height: number };
  /** The cell being typed into, or null in Ready mode. */
  edit: EditState | null;
  /** The file on disk, or null for a workbook never saved. */
  path: string | null;
  name: string;
  /** Counts edits; the workbook is unsaved while it differs from `savedVersion`. */
  version: number;
  savedVersion: number;
  /** What Undo and Redo would do, by the label it was made with; null when there is nothing to. */
  undoLabel: string | null;
  redoLabel: string | null;
  tab: RibbonTab;
  /** The File tab's page, covering the window while it's open. */
  backstage: string | null;
  ribbonCollapsed: boolean;
  /** View > Formula Bar and View > Ruler, which are the window's, not a sheet's. */
  showFormulaBar: boolean;
  showRuler: boolean;
  /** The colour each colour split button applies when clicked, by button. */
  swatches: Readonly<Record<string, string>>;
  /** The dialog showing over the window, by the name the app knows it by. */
  dialog: string | null;
  /** What the dialog is about when it isn't the selection. */
  dialogTarget: string | null;
  /** Counts each time a dialog is opened, so one opened again starts afresh. */
  dialogShown: number;
  /** The task pane docked at the window's right, by name. */
  pane: string | null;
  paneTarget: string | null;
  paneShown: number;
  /**
   * Hands the keyboard back to the sheet, as a ribbon command does when it
   * is done: to the grid, or the cell being typed in. The grid sets it.
   */
  focus: () => void;
  /** Looks at what was typed before it goes in its cell; the app sets it, for Data Validation. */
  checkEntry: EntryCheck | null;
  /** What features move along with cells inserted or deleted; the app sets them, for tables. */
  shifters: readonly Shifter[];
  /** What features do after an entry goes in its cell; the app sets them, for tables. */
  entryFollowers: readonly EntryFollower[];
  /**
   * Says why a protected sheet refused a change, when the app has more to
   * say than Excel's message (an Allow Edit Range's password to type).
   */
  onProtected: ((lock: CellLock) => void) | null;
}

/** Options for `select`. */
export interface SelectOptions {
  /** Scroll so the active cell shows, as moving with the keyboard does; on by default. */
  reveal?: boolean;
}

export interface SheetsActions {
  set: (patch: Partial<SheetsState>) => void;
  /**
   * Changes the workbook: `change` makes its edits through the Tx it's
   * given, and they recalculate and redraw once it returns. `label` names
   * the change for Undo's tip, e.g. "Typing 'Total' in A1".
   *
   * A change a protected sheet doesn't allow (see guard.ts) is taken back
   * whole and refused, saying why; the transaction then returns undefined.
   */
  transact: <T>(label: string, change: (tx: Tx) => T) => T | undefined;
  /** Takes back the last transaction, selecting what it changed. */
  undo: () => void;
  redo: () => void;
  select: (selection: Selection, options?: SelectOptions) => void;
  /** Shows another sheet, with the selection and scroll it had last time. */
  setActiveSheet: (sheetId: number) => void;
  scrollTo: (x: number, y: number) => void;
  /** Scrolls the least needed for a cell to show. */
  reveal: (row: number, col: number) => void;
  /** Sets the sheet showing's zoom, in percent (10 to 400). */
  setZoom: (percent: number) => void;
  openDialog: (name: string, target?: string | null) => void;
  /** Shows a task pane, or closes it when it's already showing. */
  togglePane: (name: string) => void;
  /** Shows a task pane afresh even when it is showing. */
  showPane: (name: string, target?: string | null) => void;
  /** Replaces the whole workbook, as opening a file does; `recalculate` works its formulas out afresh. */
  load: (workbook: Workbook, path: string | null, name: string, recalculate?: boolean) => void;
  markSaved: (path: string, name: string) => void;
}

export type Sheets = SheetsState & SheetsActions;
export type SheetsStore = StoreApi<Sheets>;

export const ZOOM_MIN = 10;
export const ZOOM_MAX = 400;

/** The first sheet that isn't hidden, which a workbook opens on. */
function firstVisible(workbook: Workbook): number {
  const sheet = workbook.sheets.find((s) => s.visibility === 'visible') ?? workbook.sheets[0];
  if (!sheet) throw new Error('A workbook needs a sheet');
  return sheet.id;
}

const START: SheetView = { selection: cellSelection(0, 0), scroll: { x: 0, y: 0 } };

export interface CreateOptions {
  path?: string | null;
  name?: string;
  /** Works the formulas out afresh, for a file saved without their values. */
  recalculate?: boolean;
  /** Clock and other options for the calculation engine, for tests. */
  engine?: ConstructorParameters<typeof Engine>[1];
}

export function createSheetsStore(workbook?: Workbook, options: CreateOptions = {}): SheetsStore {
  const engine = new Engine(workbook, options.engine);
  if (options.recalculate) engine.calculateFull();
  return createStore<Sheets>()((set, get) => {
    let history = new History();
    /** The Tx of the transaction running, which nested ones join. */
    let current: Tx | null = null;
    /** Hands out versions, never reused, so undoing back to a save reads as saved. */
    let versions = 0;

    const labels = () => ({
      undoLabel: history.undoLabels[0] ?? null,
      redoLabel: history.redoLabels[0] ?? null,
    });
    const mark = (state: SheetsState): Mark => ({
      sheetId: state.activeSheet,
      selection: state.selection,
      version: state.version,
    });

    /** Puts in a new engine around `workbook`, as undoing a structural change does. */
    const replace = (workbook: Workbook) => {
      const next = new Engine(workbook, options.engine);
      // Copies are taken mid-transaction, before it recalculated.
      next.calculateFull();
      const { revisions, activeSheet } = get();
      for (const sheet of workbook.sheets) revisions.touchLayout(sheet.id);
      set({
        engine: next,
        ...(!sheetById(workbook, activeSheet) && {
          activeSheet: firstVisible(workbook),
          selection: START.selection,
          scroll: START.scroll,
        }),
      });
    };

    /** Runs undo or redo steps, recalculating once if the engine stays the same. */
    const replay = (run: () => void) => {
      const { engine: before, revisions } = get();
      touchChanges(revisions, before.batch(run));
    };

    /** Shows the sheet and selection of a mark after undo or redo. */
    const goBack = (to: Mark) => {
      const state = get();
      if (sheetById(state.engine.workbook, to.sheetId)) state.setActiveSheet(to.sheetId);
      set((s) => ({ revision: s.revision + 1, version: to.version, ...labels() }));
      get().select(to.selection);
    };

    return {
      engine,
      revision: 0,
      revisions: new Revisions(),
      activeSheet: firstVisible(engine.workbook),
      selection: START.selection,
      drawing: null,
      scroll: START.scroll,
      views: {},
      viewport: { width: 0, height: 0 },
      edit: null,
      path: options.path ?? null,
      name: options.name ?? 'Book1',
      version: 0,
      savedVersion: 0,
      undoLabel: null,
      redoLabel: null,
      tab: 'home',
      backstage: null,
      ribbonCollapsed: false,
      showFormulaBar: true,
      showRuler: true,
      swatches: {},
      dialog: null,
      dialogTarget: null,
      dialogShown: 0,
      pane: null,
      paneTarget: null,
      paneShown: 0,
      focus: () => undefined,
      checkEntry: null,
      shifters: [],
      entryFollowers: [],
      onProtected: null,

      set: (patch) => set(patch),

      transact: (label, change) => {
        if (current) return change(current);
        const state = get();
        const steps: Step[] = [];
        const raw = createTx({ engine: () => get().engine, revisions: state.revisions });
        const tx = guardingTx(recordingTx(raw, { replace }, (step) => steps.push(step)));
        const before = mark(state);
        current = tx;
        let result!: { value: ReturnType<typeof change> };
        try {
          const changes = state.engine.batch(() => {
            result = { value: change(tx) };
          });
          touchChanges(state.revisions, changes);
        } catch (error) {
          replay(() => undoSteps(steps));
          if (!(error instanceof Protected)) throw error;
          sayProtected(get(), error.lock);
          return undefined;
        } finally {
          current = null;
        }
        if (steps.length === 0) {
          set((s) => ({ revision: s.revision + 1 }));
          return result.value;
        }
        const version = ++versions;
        history.push({ label, steps, before, after: { ...mark(get()), version } });
        set((s) => ({ revision: s.revision + 1, version, ...labels() }));
        return result.value;
      },

      undo: () => {
        if (current) return;
        const entry = history.undo();
        if (!entry) return;
        set({ edit: null });
        replay(() => undoSteps(entry.steps));
        goBack(entry.before);
      },

      redo: () => {
        if (current) return;
        const entry = history.redo();
        if (!entry) return;
        set({ edit: null });
        replay(() => redoSteps(entry.steps));
        goBack(entry.after);
      },

      select: (selection, options = {}) => {
        // Protect Sheet without Select locked cells: clicks and keys on locked cells do nothing.
        const state = get();
        if (!canSelect(activeSheetOf(state), state.engine.workbook.styles, selection.ranges))
          return;
        set({ selection, drawing: null });
        if (options.reveal !== false) get().reveal(selection.active.row, selection.active.col);
      },

      setActiveSheet: (sheetId) => {
        const state = get();
        if (sheetId === state.activeSheet || !sheetById(state.engine.workbook, sheetId)) return;
        const views = {
          ...state.views,
          [state.activeSheet]: { selection: state.selection, scroll: state.scroll },
        };
        const next = views[sheetId] ?? START;
        set({
          activeSheet: sheetId,
          views,
          selection: next.selection,
          drawing: null,
          scroll: next.scroll,
        });
      },

      scrollTo: (x, y) => {
        const { scroll } = get();
        const next = { x: Math.max(0, Math.round(x)), y: Math.max(0, Math.round(y)) };
        if (next.x !== scroll.x || next.y !== scroll.y) set({ scroll: next });
      },

      reveal: (row, col) => {
        const state = get();
        const sheet = activeSheetOf(state);
        const { width, height } = state.viewport;
        if (width <= 0 || height <= 0) return;
        const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
        const frozen = frozenSize(sheet, axes);
        const origin = scrollStart(sheet, axes);
        const cell = clampCell(row, col);
        const split = shownInSplit(sheet, axes, cell.row, cell.col);
        const fit = (start: number, end: number, from: number, room: number) => {
          if (room <= 0) return from;
          if (end - start > room || start < from) return start;
          if (end > from + room) return end - room;
          return from;
        };
        let { x, y } = state.scroll;
        if (cell.col >= (sheet.freeze?.cols ?? 0) && !split.col)
          x = fit(
            axes.cols.offset(cell.col) - origin.x,
            axes.cols.end(cell.col) - origin.x,
            x,
            width - frozen.width,
          );
        if (cell.row >= (sheet.freeze?.rows ?? 0) && !split.row)
          y = fit(
            axes.rows.offset(cell.row) - origin.y,
            axes.rows.end(cell.row) - origin.y,
            y,
            height - frozen.height,
          );
        get().scrollTo(x, y);
      },

      setZoom: (percent) => {
        const state = get();
        const sheet = activeSheetOf(state);
        const zoom = Math.round(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, percent)));
        if (zoom === sheet.zoom) return;
        const ratio = zoom / sheet.zoom;
        sheet.zoom = zoom;
        state.revisions.touchLayout(sheet.id);
        set((s) => ({
          revision: s.revision + 1,
          scroll: { x: Math.round(s.scroll.x * ratio), y: Math.round(s.scroll.y * ratio) },
        }));
      },

      openDialog: (name, target = null) =>
        set((state) => ({
          dialog: name,
          dialogTarget: target,
          dialogShown: state.dialogShown + 1,
        })),
      togglePane: (name) =>
        set((state) =>
          state.pane === name
            ? { pane: null }
            : { pane: name, paneTarget: null, paneShown: state.paneShown + 1 },
        ),
      showPane: (name, target = null) =>
        set((state) => ({ pane: name, paneTarget: target, paneShown: state.paneShown + 1 })),

      load: (next, path, name, recalculate = false) => {
        history = new History();
        const loaded = new Engine(next, options.engine);
        if (recalculate) loaded.calculateFull();
        const revisions = new Revisions();
        set((state) => ({
          engine: loaded,
          revisions,
          revision: state.revision + 1,
          activeSheet: firstVisible(next),
          selection: START.selection,
          drawing: null,
          scroll: START.scroll,
          views: {},
          edit: null,
          path,
          name,
          version: 0,
          savedVersion: 0,
          undoLabel: null,
          redoLabel: null,
        }));
      },

      markSaved: (path, name) => set((state) => ({ path, name, savedVersion: state.version })),
    };
  });
}

/** The sheet showing. */
export function activeSheetOf(state: Pick<SheetsState, 'engine' | 'activeSheet'>): Sheet {
  const sheet = sheetById(state.engine.workbook, state.activeSheet);
  if (!sheet) throw new Error(`No sheet with id ${String(state.activeSheet)}`);
  return sheet;
}

export const isDirty = (state: Pick<SheetsState, 'version' | 'savedVersion'>): boolean =>
  state.version !== state.savedVersion;

export const SheetsContext = createContext<SheetsStore | null>(null);

export function useSheetsStore(): SheetsStore {
  const store = useContext(SheetsContext);
  if (!store) throw new Error('useSheets() must be used inside Sheets');
  return store;
}

export function useSheets<T>(selector: (state: Sheets) => T): T {
  return useStore(useSheetsStore(), selector);
}

/** Remembers the colour picked from a split button, which its click then applies. */
export function useSwatch(button: string, fallback: string): [string, (color: string) => void] {
  const swatches = useSheets((state) => state.swatches);
  const set = useSheets((state) => state.set);
  return [
    swatches[button] ?? fallback,
    (color) => set({ swatches: { ...swatches, [button]: color } }),
  ];
}
