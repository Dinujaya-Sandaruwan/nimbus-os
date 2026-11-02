/**
 * The timeline's menus: Sequence, Marker and Clip in the menu bar, its
 * part of Edit, and what right-clicking a clip or an empty lane shows.
 * Entries work only while the Timeline or Program monitor has the focus,
 * so the same keys can mean something else in other panels.
 */
import type { MenuEntry } from '@/shell/menu/types';

import { clearSelectedCaptions, selectedCaptionIds } from '../../shared/commands/captions';
import { deleteSelectedLayer, selectedLayerRef } from '../../shared/commands/graphics';
import * as seq from '../../shared/commands/sequence';
import * as tr from '../../shared/commands/transitions';
import type { MontageAction, MontageEntry, MontageMenu } from '../../shared/commands/shortcuts';
import { LABELS, type LabelColor } from '../../shared/model/labels';
import { findClip, getSequence, getSource } from '../../shared/model/lookup';
import type { Id } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';
import { toolKey, TOOLS } from '../../shared/store/tools';
import * as act from './actions';
import styles from './Timeline.module.css';

/** Whether the keys and menus act on the sequence right now. */
function sequenceFocused(store: MontageStore): boolean {
  const { focusedPanel, project, activeSequenceId } = store.getState();
  const focused = focusedPanel === 'timeline' || focusedPanel === 'program';
  return focused && getSequence(project, activeSequenceId) !== null;
}

/**
 * Whether Clip's entries reach the selected clips. Effects, Effect Controls and the like work
 * on those same clips, so using one mustn't grey the menu out; only panels with a selection of
 * their own keep Clip's keys to themselves.
 */
function clipsInReach(store: MontageStore): boolean {
  const { focusedPanel, project, activeSequenceId } = store.getState();
  const own =
    focusedPanel === 'project' || focusedPanel === 'media-browser' || focusedPanel === 'source';
  return !own && getSequence(project, activeSequenceId) !== null;
}

function selectedCount(store: MontageStore): number {
  const { project, activeSequenceId, selectedClips } = store.getState();
  const sequence = getSequence(project, activeSequenceId);
  return sequence ? selectedClips.filter((id) => findClip(sequence, id)).length : 0;
}

function selectedCaptions(store: MontageStore): boolean {
  const context = seq.active(store);
  return context !== null && selectedCaptionIds(context).length > 0;
}

type Entry = Omit<MontageAction, 'onSelect' | 'type'> & {
  run: () => void;
  /** Needs selected clips as well as the focus. */
  needsClips?: boolean;
};

/** A menu entry that is off unless the sequence has the focus (and clips when asked). */
function entry(
  store: MontageStore,
  { run, needsClips, disabled, ...rest }: Entry,
  active = sequenceFocused(store),
): MontageEntry {
  const off = !active || (needsClips === true && selectedCount(store) === 0);
  return { ...rest, disabled: off || disabled === true, onSelect: run };
}

function labelEntries(store: MontageStore): MenuEntry[] {
  return (Object.keys(LABELS) as LabelColor[]).map((label) => ({
    label: LABELS[label].name,
    icon: <span className={styles.swatch} style={{ background: LABELS[label].color }} />,
    onSelect: () => {
      act.labelSelected(store, label);
    },
  }));
}

const REPLACE_FROM: readonly [act.ReplaceFrom, string][] = [
  ['source', 'From Source Monitor'],
  ['match', 'From Source Monitor, Match Frame'],
  ['bin', 'From Bin'],
];

/** Clip › Multi-Camera: one entry per angle of the selected multi-camera clips. */
function cameraEntries(store: MontageStore): MenuEntry[] {
  const { count, current } = act.selectedCameras(store);
  return Array.from({ length: count }, (_, camera) => ({
    label: `Camera ${String(camera + 1)}`,
    checked: current === camera,
    onSelect: () => {
      act.setSelectedCamera(store, camera);
    },
  }));
}

function replaceEntries(store: MontageStore): MenuEntry[] {
  return REPLACE_FROM.map(([from, label]) => ({
    label,
    disabled: act.replacementFor(store, from) === null,
    onSelect: () => {
      act.replaceSelected(store, from);
    },
  }));
}

/** Cut, copy, paste, clear and select, added to the Edit menu. */
export function timelineEditEntries(store: MontageStore): MontageEntry[] {
  const e = (item: Entry) => entry(store, item);
  const board = store.getState().clipboard !== null;
  return [
    e({
      label: 'Cut',
      keys: ['Ctrl+X'],
      needsClips: true,
      run: () => {
        act.cut(store);
      },
    }),
    e({
      label: 'Copy',
      keys: ['Ctrl+C'],
      needsClips: true,
      run: () => {
        act.copy(store);
      },
    }),
    e({
      label: 'Paste',
      keys: ['Ctrl+V'],
      disabled: !board,
      run: () => {
        act.paste(store, 'overwrite');
      },
    }),
    e({
      label: 'Paste Insert',
      keys: ['Ctrl+Shift+V'],
      disabled: !board,
      run: () => {
        act.paste(store, 'insert');
      },
    }),
    e({
      label: 'Paste Attributes',
      keys: ['Ctrl+Alt+V'],
      needsClips: true,
      disabled: !board,
      run: () => {
        act.pasteSelectedAttributes(store);
      },
    }),
    e({
      label: 'Remove Attributes',
      needsClips: true,
      run: () => {
        act.removeSelectedAttributes(store);
      },
    }),
    { type: 'separator' },
    e({
      label: 'Clear',
      keys: ['Delete', 'Backspace'],
      disabled:
        selectedCount(store) === 0 &&
        !tr.selectedTransitionRef(store) &&
        !selectedLayerRef(store) &&
        !selectedCaptions(store),
      run: () => {
        if (deleteSelectedLayer(store) || tr.removeSelectedTransition(store)) return;
        if (clearSelectedCaptions(store)) return;
        act.clearSelected(store);
      },
    }),
    e({
      label: 'Ripple Delete',
      keys: ['Shift+Delete', 'Shift+Backspace'],
      needsClips: true,
      run: () => {
        act.rippleDeleteSelected(store);
      },
    }),
    { type: 'separator' },
    e({
      label: 'Select All',
      keys: ['Ctrl+A'],
      run: () => {
        act.selectAll(store);
      },
    }),
    e({
      label: 'Deselect All',
      keys: ['Ctrl+Shift+A'],
      run: () => {
        act.deselectAll(store);
      },
    }),
  ];
}

export function clipMenu(store: MontageStore): MontageMenu {
  const inReach = clipsInReach(store);
  const e = (item: Entry) => entry(store, item, inReach);
  const linked = act.selectionLinked(store);
  return {
    label: 'Clip',
    entries: [
      e({
        label: 'Enable',
        keys: ['Shift+E'],
        needsClips: true,
        run: () => {
          act.toggleSelectedEnabled(store);
        },
      }),
      e({
        label: linked ? 'Unlink' : 'Link',
        keys: ['Ctrl+L'],
        needsClips: true,
        run: () => {
          act.setLinked(store, !linked);
        },
      }),
      e({
        label: 'Group',
        keys: ['Ctrl+G'],
        needsClips: true,
        run: () => {
          act.setGrouped(store, true);
        },
      }),
      e({
        label: 'Ungroup',
        keys: ['Ctrl+Shift+G'],
        needsClips: true,
        run: () => {
          act.setGrouped(store, false);
        },
      }),
      { type: 'separator' },
      e({
        label: 'Speed/Duration…',
        keys: ['Ctrl+R'],
        needsClips: true,
        run: () => {
          store.getState().set({ dialog: { kind: 'speed-duration' } });
        },
      }),
      e({
        label: 'Audio Gain…',
        keys: ['G'],
        needsClips: true,
        run: () => {
          store.getState().set({ dialog: { kind: 'audio-gain' } });
        },
      }),
      { type: 'separator' },
      e({
        label: 'Add Frame Hold',
        needsClips: true,
        run: () => {
          act.frameHold(store, false);
        },
      }),
      e({
        label: 'Insert Frame Hold Segment',
        needsClips: true,
        run: () => {
          act.frameHold(store, true);
        },
      }),
      e({
        label: 'Nest…',
        needsClips: true,
        run: () => {
          act.nestSelected(store);
        },
      }),
      e({
        label: 'Scene Edit Detection…',
        needsClips: true,
        run: () => {
          store.getState().set({ dialog: { kind: 'scene-edit-detection' } });
        },
      }),
      {
        label: 'Multi-Camera',
        disabled: !inReach || act.selectedCameras(store).count === 0,
        submenu: cameraEntries(store),
      },
      {
        label: 'Replace With Clip',
        disabled: !inReach || selectedCount(store) === 0,
        submenu: replaceEntries(store),
      },
      { type: 'separator' },
      e({
        label: 'Nudge Left',
        keys: ['Alt+Left'],
        needsClips: true,
        run: () => {
          act.nudge(store, -1);
        },
      }),
      e({
        label: 'Nudge Right',
        keys: ['Alt+Right'],
        needsClips: true,
        run: () => {
          act.nudge(store, 1);
        },
      }),
      {
        label: 'Label',
        disabled: !sequenceFocused(store) || selectedCount(store) === 0,
        submenu: labelEntries(store),
      },
    ],
  };
}

export function sequenceMenu(store: MontageStore): MontageMenu {
  const e = (item: Entry) => entry(store, item);
  const state = store.getState();
  const source = getSource(state.project, state.source.itemId);
  return {
    label: 'Sequence',
    entries: [
      e({
        label: 'Match Frame',
        keys: ['F'],
        run: () => {
          act.matchFrame(store);
        },
      }),
      e({
        label: 'Add Edit',
        keys: ['Ctrl+K'],
        run: () => {
          act.addEdit(store, false);
        },
      }),
      e({
        label: 'Add Edit to All Tracks',
        keys: ['Ctrl+Shift+K'],
        run: () => {
          act.addEdit(store, true);
        },
      }),
      e({
        label: 'Extend Edit',
        keys: ['E'],
        needsClips: true,
        run: () => {
          act.extendSelectedEdit(store);
        },
      }),
      e({
        label: 'Ripple Trim Previous Edit to Playhead',
        keys: ['Q'],
        run: () => {
          act.rippleTrimTo(store, 'previous');
        },
      }),
      e({
        label: 'Ripple Trim Next Edit to Playhead',
        keys: ['W'],
        run: () => {
          act.rippleTrimTo(store, 'next');
        },
      }),
      { type: 'separator' },
      e({
        label: 'Insert',
        keys: [','],
        disabled: !source,
        run: () => {
          seq.editFromSource(store, 'insert');
        },
      }),
      e({
        label: 'Overwrite',
        keys: ['.'],
        disabled: !source,
        run: () => {
          seq.editFromSource(store, 'overwrite');
        },
      }),
      e({
        label: 'Lift',
        keys: [';'],
        run: () => {
          seq.liftOrExtract(store, 'lift');
        },
      }),
      e({
        label: 'Extract',
        keys: ["'"],
        run: () => {
          seq.liftOrExtract(store, 'extract');
        },
      }),
      { type: 'separator' },
      e({
        label: 'Apply Video Transition',
        keys: ['Ctrl+D'],
        run: () => {
          tr.applyDefaultAtPlayhead(store, 'video');
        },
      }),
      e({
        label: 'Apply Audio Transition',
        keys: ['Ctrl+Shift+D'],
        run: () => {
          tr.applyDefaultAtPlayhead(store, 'audio');
        },
      }),
      e({
        label: 'Apply Default Transitions to Selection',
        keys: ['Shift+D'],
        needsClips: true,
        run: () => {
          tr.applyDefaultToSelection(store);
        },
      }),
      { type: 'separator' },
      e({
        label: 'Go to Previous Edit Point',
        keys: ['Up'],
        run: () => {
          seq.goToEdit(store, 'previous');
        },
      }),
      e({
        label: 'Go to Next Edit Point',
        keys: ['Down'],
        run: () => {
          seq.goToEdit(store, 'next');
        },
      }),
      e({
        label: 'Step Back One Frame',
        keys: ['Left'],
        run: () => {
          seq.step(store, -1);
        },
      }),
      e({
        label: 'Step Forward One Frame',
        keys: ['Right'],
        run: () => {
          seq.step(store, 1);
        },
      }),
      e({
        label: 'Step Back Five Frames',
        keys: ['Shift+Left'],
        run: () => {
          seq.step(store, -5);
        },
      }),
      e({
        label: 'Step Forward Five Frames',
        keys: ['Shift+Right'],
        run: () => {
          seq.step(store, 5);
        },
      }),
      e({
        label: 'Go to Start',
        keys: ['Home'],
        run: () => {
          seq.goToEnd(store, 'start');
        },
      }),
      e({
        label: 'Go to End',
        keys: ['End'],
        run: () => {
          seq.goToEnd(store, 'end');
        },
      }),
      { type: 'separator' },
      e({
        label: 'Zoom In',
        keys: ['='],
        run: () => {
          act.zoom(store, 1.5);
        },
      }),
      e({
        label: 'Zoom Out',
        keys: ['Minus'],
        run: () => {
          act.zoom(store, 1 / 1.5);
        },
      }),
      e({
        label: 'Zoom to Sequence',
        keys: ['\\'],
        run: () => {
          act.zoomToSequence(store);
        },
      }),
      {
        label: 'Snap in Timeline',
        keys: ['S'],
        checked: state.snapping,
        disabled: !sequenceFocused(store),
        onSelect: () => {
          store.getState().set({ snapping: !store.getState().snapping });
        },
      },
      {
        label: 'Linked Selection',
        checked: state.linkedSelection,
        onSelect: () => {
          store.getState().set({ linkedSelection: !store.getState().linkedSelection });
        },
      },
      { type: 'separator' },
      e({
        label: 'Add Video Track',
        run: () => {
          act.addTrack(store, 'video');
        },
      }),
      e({
        label: 'Add Audio Track',
        run: () => {
          act.addTrack(store, 'audio');
        },
      }),
      e({
        label: 'Delete Empty Tracks',
        run: () => {
          act.deleteEmptyTracks(store);
        },
      }),
      { type: 'separator' },
      {
        label: 'Tools',
        submenu: TOOLS.map((tool) => ({
          label: tool.name,
          keys: [toolKey(tool)].filter((key) => key !== null),
          checked: state.tool === tool.id,
          disabled: !sequenceFocused(store),
          onSelect: () => {
            store.getState().setTool(tool.id);
          },
        })),
      },
    ],
  };
}

export function markerMenu(store: MontageStore): MontageMenu {
  const e = (item: Entry) => entry(store, item);
  return {
    label: 'Markers',
    entries: [
      e({
        label: 'Mark In',
        keys: ['I'],
        run: () => {
          seq.markIn(store);
        },
      }),
      e({
        label: 'Mark Out',
        keys: ['O'],
        run: () => {
          seq.markOut(store);
        },
      }),
      e({
        label: 'Mark Clip',
        keys: ['X'],
        run: () => {
          act.markSelection(store);
        },
      }),
      { type: 'separator' },
      e({
        label: 'Go to In',
        keys: ['Shift+I'],
        run: () => {
          seq.goToMark(store, 'in');
        },
      }),
      e({
        label: 'Go to Out',
        keys: ['Shift+O'],
        run: () => {
          seq.goToMark(store, 'out');
        },
      }),
      { type: 'separator' },
      e({
        label: 'Clear In',
        keys: ['Ctrl+Shift+I'],
        run: () => {
          seq.clearMarks(store, 'in');
        },
      }),
      e({
        label: 'Clear Out',
        keys: ['Ctrl+Shift+O'],
        run: () => {
          seq.clearMarks(store, 'out');
        },
      }),
      e({
        label: 'Clear In and Out',
        keys: ['Ctrl+Shift+X'],
        run: () => {
          seq.clearMarks(store, 'both');
        },
      }),
      { type: 'separator' },
      e({
        label: 'Add Marker',
        keys: ['M'],
        run: () => {
          seq.addMarker(store);
        },
      }),
      e({
        label: 'Go to Next Marker',
        keys: ['Shift+M'],
        run: () => {
          seq.goToMarker(store, 'next');
        },
      }),
      e({
        label: 'Go to Previous Marker',
        keys: ['Ctrl+Shift+M'],
        run: () => {
          seq.goToMarker(store, 'previous');
        },
      }),
      e({
        label: 'Clear Selected Marker',
        keys: ['Ctrl+Alt+M'],
        run: () => {
          act.clearMarkerAtPlayhead(store);
        },
      }),
      e({
        label: 'Clear All Markers',
        keys: ['Ctrl+Alt+Shift+M'],
        run: () => {
          act.clearAllMarkers(store);
        },
      }),
    ],
  };
}

/** Right-clicking a clip (already selected by then) or empty lane space. */
export function laneContextMenu(
  store: MontageStore,
  clipId: Id | null,
  trackId: Id | null,
  frame: number,
): MenuEntry[] {
  const plain = (entries: MontageEntry[]): MenuEntry[] =>
    entries.map((item) => {
      if (item.type === 'separator' || item.type === 'header') return item;
      const { keys: _keys, submenu, ...rest } = item;
      return submenu ? { ...rest, submenu: plain(submenu) } : rest;
    });
  if (!clipId) {
    const gap = trackId !== null && act.hasGapAt(store, trackId, frame);
    return [
      {
        label: 'Ripple Delete',
        disabled: !gap,
        onSelect: () => {
          if (trackId) act.closeGapAt(store, trackId, frame);
        },
      },
      ...plain(
        timelineEditEntries(store).filter(
          (item) => 'label' in item && item.label.startsWith('Paste'),
        ),
      ),
    ];
  }
  const edit = plain(timelineEditEntries(store));
  const pick = (label: string) => edit.filter((item) => 'label' in item && item.label === label);
  return [
    ...pick('Cut'),
    ...pick('Copy'),
    ...pick('Paste Attributes'),
    ...pick('Remove Attributes'),
    { type: 'separator' },
    ...pick('Clear'),
    ...pick('Ripple Delete'),
    { type: 'separator' },
    ...plain(
      clipMenu(store).entries.filter(
        (item) => !('label' in item && item.label.startsWith('Nudge')),
      ),
    ),
  ];
}
