/**
 * Caption commands on the active sequence, for the Timeline, the Text
 * panel and the menus: new caption tracks, adding captions at the
 * playhead, and clearing the selected ones. Each commits one History step
 * with the name Premiere gives it.
 */
import {
  addCaption,
  addCaptionTrack,
  findCaption,
  removeCaptions,
  shownCaptionTrack,
} from '../edit/captions';
import type { Id } from '../model/types';
import type { MontageStore } from '../store/store';
import { secondsToFrames } from '../time';
import { active, commitSequence, type Active } from './sequence';

export const NEW_CAPTION_TRACK = 'New Captions Track';
export const ADD_CAPTION = 'Add Caption';
export const EDIT_CAPTION = 'Edit Caption';
export const MOVE_CAPTIONS = 'Move Captions';
export const TRIM_CAPTION = 'Trim Caption';
export const CLEAR = 'Clear';

/** How long a caption added at the playhead lasts. */
export const CAPTION_SECONDS = 3;

/** The selected captions that are in the active sequence. */
export function selectedCaptionIds(context: Active): Id[] {
  return context.state.selectedCaptions.filter((id) => findCaption(context.sequence, id));
}

/** Adds a caption track on top of the active sequence and shows it. */
export function newCaptionTrack(store: MontageStore): Id | null {
  const context = active(store);
  if (!context) return null;
  const added = addCaptionTrack(context.sequence);
  commitSequence(store, NEW_CAPTION_TRACK, added.sequence);
  return added.trackId;
}

/**
 * Adds an empty caption at the playhead on `trackId`, or on the shown
 * caption track, making one if there's none, and selects it.
 */
export function addCaptionAtPlayhead(store: MontageStore, trackId?: Id): Id | null {
  const context = active(store);
  if (!context) return null;
  let sequence = context.sequence;
  let onTrack = trackId ?? shownCaptionTrack(sequence)?.id ?? sequence.captionTracks[0]?.id;
  if (!onTrack) {
    const added = addCaptionTrack(sequence);
    sequence = added.sequence;
    onTrack = added.trackId;
  }
  const duration = secondsToFrames(CAPTION_SECONDS, sequence.rate);
  const added = addCaption(sequence, onTrack, context.view.playhead, duration);
  if (!added) return null;
  commitSequence(store, ADD_CAPTION, added.sequence, {
    selectedCaptions: [added.captionId],
    selectedClips: [],
  });
  return added.captionId;
}

/** Clears the selected captions; false if none are selected. */
export function clearSelectedCaptions(store: MontageStore): boolean {
  const context = active(store);
  if (!context) return false;
  const ids = selectedCaptionIds(context);
  if (!ids.length) return false;
  commitSequence(store, CLEAR, removeCaptions(context.sequence, new Set(ids)), {
    selectedCaptions: [],
  });
  return true;
}
