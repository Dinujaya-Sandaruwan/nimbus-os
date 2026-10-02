/**
 * Transition commands on the active sequence, shared by the Timeline, the
 * Effects panel and Effect Controls: Apply Default Transition, dropping a
 * transition on an edge, and changing or removing the selected one.
 */
import {
  applyDefaultTransition,
  applyTransition,
  clipEdges,
  edgesAt,
  findTransition,
  placementOf,
  removeTransitions,
  setTransitionAlignment,
  setTransitionDuration,
  updateTransitions,
  type Alignment,
  type Edge,
} from '../edit/transitions';
import { effectContext } from '../edit/effects';
import { putSequence } from '../edit/sequence';
import { findClip } from '../model/lookup';
import type { Id, ParamValue, TrackKind, Transition } from '../model/types';
import { newTransition, transitionDef } from '../transitions/registry';
import type { MontageStore } from '../store/store';
import { targetedTracks } from '../store/targets';
import { active, commitSequence, selectedClipIds } from './sequence';

const APPLY_LABEL: Record<TrackKind, string> = {
  video: 'Apply Video Transition',
  audio: 'Apply Audio Transition',
};

/**
 * Ctrl+D and Ctrl+Shift+D: the default transition at the edit point under
 * the playhead on the targeted tracks of that kind.
 */
export function applyDefaultAtPlayhead(store: MontageStore, kind: TrackKind): void {
  const c = active(store);
  if (!c) return;
  const targets = targetedTracks(c.view, c.sequence);
  const tracks = (kind === 'video' ? c.sequence.videoTracks : c.sequence.audioTracks).filter((t) =>
    targets.has(t.id),
  );
  const edges = edgesAt(tracks, c.view.playhead);
  const type = c.state.defaultTransitions[kind];
  const next = applyDefaultTransition(c.state.project, c.sequence, kind, edges, type);
  commitSequence(store, APPLY_LABEL[kind], next);
}

/** Shift+D: the default video and audio transitions at both ends of each selected clip. */
export function applyDefaultToSelection(store: MontageStore): void {
  const c = active(store);
  if (!c) return;
  const edges = clipEdges(selectedClipIds(c));
  const { project, defaultTransitions } = c.state;
  let next = applyDefaultTransition(project, c.sequence, 'video', edges, defaultTransitions.video);
  next = applyDefaultTransition(project, next, 'audio', edges, defaultTransitions.audio);
  commitSequence(store, 'Apply Default Transitions to Selection', next);
}

/**
 * A transition dropped on a clip edge, at the default length, centred on
 * a cut and otherwise at the edge; it becomes the selection.
 */
export function dropTransition(store: MontageStore, edge: Edge, type: string): void {
  const c = active(store);
  const def = transitionDef(type);
  if (!c || !def) return;
  const placement = placementOf(c.sequence, edge);
  if (placement?.track.kind !== def.category) return;
  // Place the default first so its length fits the clips, then change its kind.
  const fitted = applyDefaultTransition(c.state.project, c.sequence, def.category, [edge], type);
  const clip = findClip(fitted, placement.clip.id)?.clip;
  const placed = placement.side === 'in' ? clip?.transitionIn : clip?.transitionOut;
  if (!placed) return;
  commitSequence(store, `Apply ${def.name}`, fitted, {
    selectedClips: [],
    selectedTransition: placed.id,
  });
}

export function selectTransition(store: MontageStore, id: Id | null): void {
  store.getState().set({ selectedClips: [], selectedTransition: id });
}

/** The selected transition in the active sequence, with where it sits. */
export function selectedTransitionRef(store: MontageStore) {
  const c = active(store);
  const id = c?.state.selectedTransition;
  return c && id ? findTransition(c.sequence, id) : null;
}

export function removeSelectedTransition(store: MontageStore): boolean {
  const c = active(store);
  const id = c?.state.selectedTransition;
  if (!c || !id || !findTransition(c.sequence, id)) return false;
  commitSequence(store, 'Clear', removeTransitions(c.sequence, [id]), { selectedTransition: null });
  return true;
}

function change(store: MontageStore, id: Id, label: string, fn: (t: Transition) => Transition) {
  const c = active(store);
  if (c) commitSequence(store, label, updateTransitions(c.sequence, [id], fn));
}

export function setDuration(store: MontageStore, id: Id, frames: number): void {
  const c = active(store);
  if (c)
    commitSequence(store, 'Transition Duration', setTransitionDuration(c.sequence, id, frames));
}

/**
 * Starts dragging a transition's length, e.g. from its edge in the
 * timeline: each call sets it from its length when the drag began, all as
 * one History step.
 */
export function dragDuration(store: MontageStore, id: Id): (frames: number) => void {
  let first = true;
  return (frames) => {
    const c = active(store);
    if (!c) return;
    const next = setTransitionDuration(c.sequence, id, frames);
    if (next === c.sequence) return;
    c.state.commit('Transition Duration', putSequence(c.state.project, next), { amend: !first });
    first = false;
  };
}

export function setAlignment(
  store: MontageStore,
  id: Id,
  alignment: Exclude<Alignment, 'custom'>,
): void {
  const c = active(store);
  if (c) commitSequence(store, 'Alignment', setTransitionAlignment(c.sequence, id, alignment));
}

export function setReversed(store: MontageStore, id: Id, reversed: boolean): void {
  change(store, id, 'Reverse', (t) => ({ ...t, reversed }));
}

export function setTransitionParam(
  store: MontageStore,
  id: Id,
  key: string,
  name: string,
  value: ParamValue,
): void {
  change(store, id, name, (t) => ({ ...t, params: { ...t.params, [key]: value } }));
}

/** Swaps the selected transition for another kind, keeping its length and place. */
export function replaceTransition(store: MontageStore, id: Id, type: string): void {
  const c = active(store);
  const ref = c && findTransition(c.sequence, id);
  const def = transitionDef(type);
  if (!c || !ref || def?.category !== ref.track.kind) return;
  const { duration, offset } = ref.transition;
  const context = effectContext(c.state.project, c.sequence, ref.clip);
  const fresh = newTransition(type, duration, offset, context);
  if (!fresh) return;
  const next = applyTransition(c.sequence, { clipId: ref.clip.id, side: ref.side }, fresh);
  commitSequence(store, `Apply ${def.name}`, next, { selectedTransition: fresh.id });
}

/** Set Selected as Default Transition. */
export function setDefaultTransition(store: MontageStore, type: string): void {
  const def = transitionDef(type);
  if (!def) return;
  const state = store.getState();
  state.set({ defaultTransitions: { ...state.defaultTransitions, [def.category]: type } });
}
