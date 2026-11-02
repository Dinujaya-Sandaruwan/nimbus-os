/**
 * Track targeting and source patching: which tracks edits at the playhead
 * work on, and where Source monitor edits land. Both are kept per sequence
 * in its view and default to every track, and to V1 and A1.
 */
import type { SourcePatch } from '../edit/source';
import type { Id, Sequence } from '../model/types';
import type { SequenceView } from './store';

export function targetedTracks(view: SequenceView, sequence: Sequence): Set<Id> {
  const all = [...sequence.videoTracks, ...sequence.audioTracks].map((t) => t.id);
  if (!view.targets) return new Set(all);
  const targets = new Set(view.targets);
  return new Set(all.filter((id) => targets.has(id)));
}

/** The view's targets with `trackId` turned on or off. */
export function toggleTarget(view: SequenceView, sequence: Sequence, trackId: Id): Id[] {
  const targets = targetedTracks(view, sequence);
  if (targets.has(trackId)) targets.delete(trackId);
  else targets.add(trackId);
  return [...targets];
}

export function sourcePatchOf(view: SequenceView, sequence: Sequence): SourcePatch {
  const ids = new Set([...sequence.videoTracks, ...sequence.audioTracks].map((t) => t.id));
  const known = (id: Id | null | undefined) => (id && ids.has(id) ? id : null);
  if (!view.patch)
    return {
      video: sequence.videoTracks[0]?.id ?? null,
      audio: sequence.audioTracks[0]?.id ?? null,
    };
  return { video: known(view.patch.video), audio: known(view.patch.audio) };
}
