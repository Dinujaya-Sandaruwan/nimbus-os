/**
 * Mixer edits on the active sequence: a track's fader, pan, mute and
 * solo, and the master fader. Dragging a fader or knob is one History
 * step, however far it moves.
 */
import { putSequence } from '../edit/sequence';
import { setTrack, type TrackSettings } from '../edit/tracks';
import type { Id, Sequence } from '../model/types';
import type { MontageStore } from '../store/store';
import { active, commitSequence } from './sequence';

/** A track's id, or null for the master fader. */
export type MixTarget = Id | null;

function withMix(sequence: Sequence, target: MixTarget, settings: TrackSettings): Sequence {
  if (target !== null) return setTrack(sequence, target, settings);
  const volume = settings.volume ?? sequence.masterVolume;
  return volume === sequence.masterVolume ? sequence : { ...sequence, masterVolume: volume };
}

const LABELS: Record<keyof TrackSettings, string> = {
  name: 'Rename Track',
  locked: 'Lock Track',
  syncLock: 'Sync Lock',
  output: 'Mute Track',
  solo: 'Solo Track',
  height: 'Track Height',
  volume: 'Track Volume',
  pan: 'Track Pan',
};

function labelOf(target: MixTarget, settings: TrackSettings): string {
  if (target === null) return 'Master Volume';
  const key = Object.keys(settings)[0] as keyof TrackSettings | undefined;
  return key ? LABELS[key] : 'Mix';
}

/** Sets a track's (or the master's) mix at once. */
export function setMix(store: MontageStore, target: MixTarget, settings: TrackSettings): void {
  const c = active(store);
  if (c) commitSequence(store, labelOf(target, settings), withMix(c.sequence, target, settings));
}

/** Starts a fader or knob drag: each call sets the mix, all as one History step. */
export function dragMix(store: MontageStore, target: MixTarget): (settings: TrackSettings) => void {
  let first = true;
  return (settings) => {
    const c = active(store);
    if (!c) return;
    const next = withMix(c.sequence, target, settings);
    if (next === c.sequence) return;
    c.state.commit(labelOf(target, settings), putSequence(c.state.project, next), {
      amend: !first,
    });
    first = false;
  };
}
