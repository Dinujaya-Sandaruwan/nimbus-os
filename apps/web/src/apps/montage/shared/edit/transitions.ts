/**
 * Transition edits: placing one at a clip's edge or at a cut, removing and
 * changing them, and the edges Apply Default Transition works on. A
 * transition at a cut always lives on the incoming clip's `transitionIn`.
 */
import { clipEnd, findClip } from '../model/lookup';
import type { Clip, Id, Project, Sequence, Track, TrackKind, Transition } from '../model/types';
import { roundToFrames } from '../time';
import { newTransition, transitionDef } from '../transitions/registry';
import { effectContext } from './effects';
import { mapClips, updateTrack, withClips } from './sequence';

/** One end of a clip. */
export interface Edge {
  clipId: Id;
  side: 'in' | 'out';
}

/** Where a transition sits over its cut, as Premiere's Alignment menu names it. */
export type Alignment = 'center' | 'start' | 'end' | 'custom';

export function alignedOffset(alignment: Exclude<Alignment, 'custom'>, duration: number): number {
  if (alignment === 'start') return 0;
  if (alignment === 'end') return duration;
  return Math.floor(duration / 2);
}

export function alignmentOf(transition: Pick<Transition, 'duration' | 'offset'>): Alignment {
  const { duration, offset } = transition;
  if (offset === 0) return 'start';
  if (offset === duration) return 'end';
  if (offset === Math.floor(duration / 2)) return 'center';
  return 'custom';
}

/** Where an edge's transition is stored and what it joins. */
export interface Placement {
  track: Track;
  /** The clip holding it, and at which end. */
  clip: Clip;
  side: 'in' | 'out';
  /** The clip on the other side of the cut, if the edge is one. */
  other: Clip | null;
}

/** Resolves an edge to where its transition goes: a cut's belongs to the clip after it. */
export function placementOf(sequence: Sequence, edge: Edge): Placement | null {
  const ref = findClip(sequence, edge.clipId);
  if (!ref) return null;
  const { track, clip } = ref;
  const i = track.clips.indexOf(clip);
  if (edge.side === 'in') {
    const before = track.clips[i - 1];
    const other = before && clipEnd(before) === clip.start ? before : null;
    return { track, clip, side: 'in', other };
  }
  const after = track.clips[i + 1];
  if (after?.start === clipEnd(clip)) return { track, clip: after, side: 'in', other: clip };
  return { track, clip, side: 'out', other: null };
}

/** The longest a transition at this placement can be, in frames. */
export function maxDuration(placement: Placement, offset: number, duration: number): number {
  const { clip, other } = placement;
  if (!other) return Math.max(1, Math.min(duration, clip.duration));
  // Each side can only cover as much of its own clip as there is.
  const before = offset > 0 ? (other.duration * duration) / offset : Infinity;
  const after = duration - offset > 0 ? (clip.duration * duration) / (duration - offset) : Infinity;
  return Math.max(1, Math.floor(Math.min(duration, before, after)));
}

function withTransition(clip: Clip, side: 'in' | 'out', transition: Transition | null): Clip {
  return side === 'in'
    ? { ...clip, transitionIn: transition }
    : { ...clip, transitionOut: transition };
}

/** Puts `transition` at the edge, replacing any there; a cut's replaces the outgoing clip's too. */
export function applyTransition(sequence: Sequence, edge: Edge, transition: Transition): Sequence {
  const placement = placementOf(sequence, edge);
  const def = transitionDef(transition.type);
  if (!placement || placement.track.locked || def?.category !== placement.track.kind)
    return sequence;
  const { track, clip, side, other } = placement;
  return updateTrack(sequence, track.id, (t) =>
    withClips(
      t,
      t.clips.map((c) => {
        if (c === clip) return withTransition(c, side, transition);
        if (c === other && c.transitionOut) return { ...c, transitionOut: null };
        return c;
      }),
    ),
  );
}

export interface TransitionRef {
  track: Track;
  clip: Clip;
  side: 'in' | 'out';
  transition: Transition;
}

export function findTransition(sequence: Sequence, id: Id): TransitionRef | null {
  for (const track of [...sequence.videoTracks, ...sequence.audioTracks])
    for (const clip of track.clips) {
      if (clip.transitionIn?.id === id)
        return { track, clip, side: 'in', transition: clip.transitionIn };
      if (clip.transitionOut?.id === id)
        return { track, clip, side: 'out', transition: clip.transitionOut };
    }
  return null;
}

/** Changes the transitions with these ids; returning null removes one. */
export function updateTransitions(
  sequence: Sequence,
  ids: readonly Id[],
  fn: (transition: Transition) => Transition | null,
): Sequence {
  const set = new Set(ids);
  const change = (t: Transition | null) => (t && set.has(t.id) ? fn(t) : t);
  return mapClips(sequence, (clip) => {
    const transitionIn = change(clip.transitionIn);
    const transitionOut = change(clip.transitionOut);
    if (transitionIn === clip.transitionIn && transitionOut === clip.transitionOut) return clip;
    return { ...clip, transitionIn, transitionOut };
  });
}

export function removeTransitions(sequence: Sequence, ids: readonly Id[]): Sequence {
  return updateTransitions(sequence, ids, () => null);
}

/**
 * Sets a transition's length in frames, keeping its alignment (a custom
 * one keeps the same share before the cut) and fitting its clips.
 */
export function setTransitionDuration(sequence: Sequence, id: Id, frames: number): Sequence {
  const ref = findTransition(sequence, id);
  if (!ref) return sequence;
  const { transition } = ref;
  const alignment = alignmentOf(transition);
  const offsetFor = (duration: number) =>
    alignment === 'custom'
      ? Math.round((transition.offset / transition.duration) * duration)
      : alignedOffset(alignment, duration);
  const placement = placementOf(sequence, { clipId: ref.clip.id, side: ref.side });
  let duration = Math.max(1, Math.round(frames));
  if (placement) duration = maxDuration(placement, offsetFor(duration), duration);
  return updateTransitions(sequence, [id], (t) => ({
    ...t,
    duration,
    offset: offsetFor(duration),
  }));
}

/** Where the transition sits over its cut; a one-sided one has nothing to align to. */
export function setTransitionAlignment(
  sequence: Sequence,
  id: Id,
  alignment: Exclude<Alignment, 'custom'>,
): Sequence {
  return updateTransitions(sequence, [id], (t) => ({
    ...t,
    offset: alignedOffset(alignment, t.duration),
  }));
}

/** The edges of clips with an edit point at `frame` on these tracks. */
export function edgesAt(tracks: readonly Track[], frame: number): Edge[] {
  const edges: Edge[] = [];
  for (const track of tracks) {
    if (track.locked) continue;
    for (const clip of track.clips) {
      if (clip.start === frame) edges.push({ clipId: clip.id, side: 'in' });
      else if (clipEnd(clip) === frame) edges.push({ clipId: clip.id, side: 'out' });
    }
  }
  return edges;
}

/** Both edges of each clip. */
export function clipEdges(clipIds: readonly Id[]): Edge[] {
  return clipIds.flatMap((clipId) => [
    { clipId, side: 'in' as const },
    { clipId, side: 'out' as const },
  ]);
}

/**
 * Applies the default transition of the kind to the edges on tracks of that
 * kind, at the project's default length: centred on cuts, and starting or
 * ending at a lone clip's edge.
 */
export function applyDefaultTransition(
  project: Project,
  sequence: Sequence,
  kind: TrackKind,
  edges: readonly Edge[],
  type: string,
): Sequence {
  const seconds =
    kind === 'video'
      ? project.settings.videoTransitionDuration
      : project.settings.audioTransitionDuration;
  const length = Math.max(1, roundToFrames(seconds, sequence.rate));
  let next = sequence;
  const done = new Set<string>();
  for (const edge of edges) {
    const placement = placementOf(next, edge);
    if (placement?.track.kind !== kind) continue;
    const key = `${placement.clip.id}:${placement.side}`;
    if (done.has(key)) continue;
    done.add(key);
    const alignment = placement.other ? 'center' : placement.side === 'in' ? 'start' : 'end';
    const duration = maxDuration(placement, alignedOffset(alignment, length), length);
    const context = effectContext(project, next, placement.clip);
    const transition = newTransition(type, duration, alignedOffset(alignment, duration), context);
    if (transition) next = applyTransition(next, edge, transition);
  }
  return next;
}
