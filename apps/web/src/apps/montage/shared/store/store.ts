/**
 * One Montage window's state: the project and its history, the open
 * sequences and where each is viewed, the selection, the Source monitor
 * and the current tool. Each window gets its own store.
 */
import { createContext, useContext } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';

import {
  amend,
  canRedo,
  canUndo,
  createHistory,
  currentProject,
  jumpTo,
  record,
  type History,
} from '../history';
import type { MontageDialog } from '../dialogs';
import type { ClipBoard } from '../edit/clipboard';
import type { SourcePatch } from '../edit/source';
import type { ProjectFile } from '../model/file';
import type { Id, Project } from '../model/types';
import { DEFAULT_TRANSITION } from '../transitions/registry';
import type { PanelId } from '../panels';
import type { ToolId } from './tools';

/** How one sequence is being looked at. */
export interface SequenceView {
  playhead: number;
  /** Timeline zoom in pixels per frame. */
  zoom: number;
  /** Timeline scroll from the start, in pixels. */
  scroll: number;
  /** Tracks targeted for edits at the playhead; null for all of them. */
  targets: Id[] | null;
  /** Tracks the Source monitor's video and audio go on; null for V1 and A1. */
  patch: SourcePatch | null;
}

export type MonitorId = 'source' | 'program';

/** A monitor's view settings, from its wrench menu. */
export interface MonitorSettings {
  /** Playback resolution: 1 is full, 0.5 half, down to 0.125. */
  resolution: number;
  /** Resolution while paused. */
  pausedResolution: number;
  /** Start again from the beginning (or the in point) at the end. */
  loop: boolean;
  safeMargins: boolean;
  /** The Program monitor's Multi-Camera view: every angle beside the program. */
  multiCamera: boolean;
  /** Fit the frame in the monitor, or show it at a percentage of its size. */
  zoom: 'fit' | number;
}

export const DEFAULT_MONITOR: MonitorSettings = {
  resolution: 0.5,
  pausedResolution: 1,
  loop: false,
  safeMargins: false,
  multiCamera: false,
  zoom: 'fit',
};

/** What's playing: which monitor, and how fast (negative plays backwards). */
export interface Playback {
  monitor: MonitorId;
  rate: number;
}

/** A voice-over being recorded onto an audio track. */
export interface Recording {
  sequenceId: Id;
  trackId: Id;
  /** Seconds left before recording starts, or null once it has. */
  countdown: number | null;
  /** The frame the take starts at. */
  from: number;
}

export const DEFAULT_VIEW: SequenceView = {
  playhead: 0,
  zoom: 2,
  scroll: 0,
  targets: null,
  patch: null,
};

export interface MontageState {
  project: Project;
  history: History;
  /** The project as last saved, opened or created, to tell if there are changes. */
  saved: Project | null;
  path: string | null;
  name: string;
  /** Sequences open as Timeline tabs, and the one in front. */
  openSequences: Id[];
  activeSequenceId: Id | null;
  views: Record<Id, SequenceView>;
  /** Selected timeline clips in the active sequence. */
  selectedClips: Id[];
  /** Selected captions in the active sequence; selecting clips drops them. */
  selectedCaptions: Id[];
  /** The transition selected in the timeline; selecting clips drops it. */
  selectedTransition: Id | null;
  /**
   * The graphic layer picked in the Program monitor or Essential Graphics:
   * an effect on a graphic clip. It counts only while that clip is selected.
   */
  selectedLayer: { clipId: Id; effectId: Id } | null;
  /**
   * The mask picked in Effect Controls, which the Program monitor outlines
   * for reshaping. Selecting clips drops it.
   */
  selectedMask: { clipId: Id; effectId: Id; maskId: Id } | null;
  /**
   * The effect a mask is being drawn for, point by point in the Program
   * monitor, after Create Free Draw Bezier. Selecting clips drops it.
   */
  drawingMask: { clipId: Id; effectId: Id } | null;
  /** What Apply Default Transition puts in, by type. */
  defaultTransitions: { video: string; audio: string };
  /** Selected items in the Project panel. */
  selectedItems: Id[];
  /** The Project panel's open bin. */
  currentBin: Id | null;
  /** The Project panel item whose name is being edited. */
  renamingItem: Id | null;
  /** The Montage dialog showing, if any. */
  dialog: MontageDialog | null;
  /** What the Source monitor shows, and where, in seconds. */
  source: { itemId: Id | null; time: number };
  /** The panel keyboard shortcuts go to. */
  focusedPanel: PanelId | null;
  tool: ToolId;
  snapping: boolean;
  linkedSelection: boolean;
  /** Timeline clips last copied or cut. */
  clipboard: ClipBoard | null;
  status: string | null;
  /** Something the user should know about an edit they just made; a new object shows it again. */
  notice: { text: string } | null;
  playback: Playback | null;
  recording: Recording | null;
  monitors: Record<MonitorId, MonitorSettings>;
  /** Toggle Proxies: the monitors play video from its proxies, where it has them. */
  proxies: boolean;
}

export interface CommitOptions {
  /** Continue the current step instead of adding one, if it has this label. */
  amend?: boolean;
}

export interface MontageActions {
  /** Makes `project` current as a new undoable step called `label`. */
  commit: (label: string, project: Project, options?: CommitOptions) => void;
  undo: () => void;
  redo: () => void;
  jumpToHistory: (index: number) => void;
  /** Marks the current project as saved at `path`. */
  markSaved: (path: string, name: string) => void;
  /** Starts over on an opened project, its Timelines as they were saved. */
  load: (file: ProjectFile, path: string | null, name: string) => void;
  openSequence: (id: Id) => void;
  closeSequence: (id: Id) => void;
  updateView: (sequenceId: Id, patch: Partial<SequenceView>) => void;
  setTool: (tool: ToolId) => void;
  set: (patch: Partial<MontageState>) => void;
}

export type Montage = MontageState & MontageActions;
export type MontageStore = StoreApi<Montage>;

/** Drops UI state that points at things no longer in the project. */
function reconcile(state: MontageState, project: Project): Partial<MontageState> {
  const exists = (id: Id) => id in project.items;
  const openSequences = state.openSequences.filter(exists);
  const activeSequenceId =
    state.activeSequenceId && exists(state.activeSequenceId)
      ? state.activeSequenceId
      : (openSequences[0] ?? null);
  const selectedItems = state.selectedItems.filter(exists);
  const currentBin = state.currentBin && exists(state.currentBin) ? state.currentBin : null;
  const renamingItem = state.renamingItem && exists(state.renamingItem) ? state.renamingItem : null;
  const itemId = state.source.itemId && exists(state.source.itemId) ? state.source.itemId : null;
  return {
    project,
    openSequences,
    activeSequenceId,
    selectedItems,
    currentBin,
    renamingItem,
    source: itemId === state.source.itemId ? state.source : { itemId, time: 0 },
  };
}

/** A window's state on a project just made or opened. */
function initialState(project: Project, path: string | null, name: string): MontageState {
  return {
    project,
    history: createHistory(project),
    saved: project,
    path,
    name,
    openSequences: [],
    activeSequenceId: null,
    views: {},
    selectedClips: [],
    selectedCaptions: [],
    selectedTransition: null,
    selectedLayer: null,
    selectedMask: null,
    drawingMask: null,
    defaultTransitions: { ...DEFAULT_TRANSITION },
    selectedItems: [],
    currentBin: null,
    renamingItem: null,
    dialog: null,
    source: { itemId: null, time: 0 },
    focusedPanel: null,
    tool: 'selection',
    snapping: true,
    linkedSelection: true,
    clipboard: null,
    status: null,
    notice: null,
    playback: null,
    recording: null,
    monitors: { source: DEFAULT_MONITOR, program: DEFAULT_MONITOR },
    proxies: false,
  };
}

export function createMontageStore(
  project: Project,
  path: string | null,
  name: string,
): MontageStore {
  return createStore<Montage>()((set, get) => {
    const show = (history: History) => {
      const state = get();
      if (history === state.history) return;
      set({ history, ...reconcile(state, currentProject(history)) });
    };
    /** Moves through history, reopening a sequence if that leaves no Timeline showing. */
    const travel = (history: History) => {
      const before = get().project;
      show(history);
      const { project, activeSequenceId, openSequence } = get();
      if (activeSequenceId) return;
      const returned = Object.values(project.items).find(
        (item) => item.kind === 'sequence' && !(item.id in before.items),
      );
      if (returned) openSequence(returned.id);
    };
    return {
      ...initialState(project, path, name),

      commit: (label, next, options = {}) => {
        const { history } = get();
        show((options.amend ? amend : record)(history, label, next));
      },
      undo: () => {
        const { history } = get();
        if (canUndo(history)) travel(jumpTo(history, history.index - 1));
      },
      redo: () => {
        const { history } = get();
        if (canRedo(history)) travel(jumpTo(history, history.index + 1));
      },
      jumpToHistory: (index) => {
        travel(jumpTo(get().history, index));
      },
      markSaved: (savedPath, savedName) => {
        set((state) => ({ saved: state.project, path: savedPath, name: savedName }));
      },
      load: ({ project: opened, session }, openedPath, openedName) => {
        const { monitors, proxies, focusedPanel, tool, snapping, linkedSelection } = get();
        const views: Record<Id, SequenceView> = {};
        for (const [id, view] of Object.entries(session.views))
          views[id] = { ...DEFAULT_VIEW, ...view };
        set({
          ...initialState(opened, openedPath, openedName),
          openSequences: session.openSequences,
          activeSequenceId: session.activeSequenceId,
          views,
          // The tools and monitor setup belong to the window, not the project.
          monitors,
          proxies,
          focusedPanel,
          tool,
          snapping,
          linkedSelection,
        });
      },
      openSequence: (id) => {
        set((state) => ({
          openSequences: state.openSequences.includes(id)
            ? state.openSequences
            : [...state.openSequences, id],
          activeSequenceId: id,
          selectedClips: state.activeSequenceId === id ? state.selectedClips : [],
          selectedCaptions: state.activeSequenceId === id ? state.selectedCaptions : [],
          selectedTransition: state.activeSequenceId === id ? state.selectedTransition : null,
        }));
      },
      closeSequence: (id) => {
        set((state) => {
          const index = state.openSequences.indexOf(id);
          const openSequences = state.openSequences.filter((s) => s !== id);
          if (state.activeSequenceId !== id) return { openSequences };
          const next = openSequences[Math.min(index, openSequences.length - 1)] ?? null;
          return {
            openSequences,
            activeSequenceId: next,
            selectedClips: [],
            selectedCaptions: [],
            selectedTransition: null,
          };
        });
      },
      updateView: (sequenceId, patch) => {
        set((state) => ({
          views: {
            ...state.views,
            [sequenceId]: { ...(state.views[sequenceId] ?? DEFAULT_VIEW), ...patch },
          },
        }));
      },
      setTool: (tool) => {
        set({ tool });
      },
      set: (patch) => {
        // A new clip selection replaces a selected transition, as in
        // Premiere, selected captions, a graphic layer picked in the
        // Program monitor, and a mask picked or being drawn.
        const clips = 'selectedClips' in patch;
        set({
          ...patch,
          ...(clips && !('selectedCaptions' in patch) && { selectedCaptions: [] }),
          ...(clips && !('selectedTransition' in patch) && { selectedTransition: null }),
          ...(clips && !('selectedLayer' in patch) && { selectedLayer: null }),
          ...(clips && !('selectedMask' in patch) && { selectedMask: null }),
          ...(clips && !('drawingMask' in patch) && { drawingMask: null }),
        });
      },
    };
  });
}

export const MontageContext = createContext<MontageStore | null>(null);

export function useMontageStore(): MontageStore {
  const store = useContext(MontageContext);
  if (!store) throw new Error('useMontage() must be used inside Montage');
  return store;
}

export function useMontage<T>(selector: (state: Montage) => T): T {
  return useStore(useMontageStore(), selector);
}

export const isDirty = (state: Pick<MontageState, 'project' | 'saved'>): boolean =>
  state.project !== state.saved;

export function sequenceView(state: Pick<MontageState, 'views'>, id: Id | null): SequenceView {
  return (id ? state.views[id] : undefined) ?? DEFAULT_VIEW;
}
