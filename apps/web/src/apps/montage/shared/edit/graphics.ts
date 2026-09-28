/**
 * Making graphics, as Premiere's Type and shape tools and title templates
 * do: a graphic clip goes on the first free video track above the
 * pictures at the playhead, and its text and shapes are layers on it.
 */
import { effectDef, paramDefault } from '../effects/registry';
import type { GraphicLayerType } from '../graphics/scene';
import { createClip, createEffect, createGenerated } from '../model/create';
import { addItems, uniqueName } from '../model/items';
import { clipAt, clipEnd, findClip, getSequence } from '../model/lookup';
import type { Clip, Effect, Id, ParamValue, Project, Sequence } from '../model/types';
import { secondsToFrames } from '../time';
import { effectContext } from './effects';
import { placeClips } from './place';
import { putSequence, updateClips } from './sequence';
import { addTracks } from './tracks';

export interface LayerSpec {
  type: GraphicLayerType;
  /** Settings that differ from the layer's defaults. */
  values?: Record<string, ParamValue>;
}

/**
 * The video track a new graphic of `duration` frames at `start` goes on:
 * the lowest one above every clip showing at `start` that's free for its
 * length. Null when every such track is taken and a new one is needed.
 */
export function graphicTrack(sequence: Sequence, start: number, duration: number): Id | null {
  const tracks = sequence.videoTracks;
  let lowest = 0;
  tracks.forEach((track, i) => {
    if (clipAt(track, start)) lowest = i + 1;
  });
  const free = tracks
    .slice(lowest)
    .find(
      (track) =>
        !track.locked &&
        track.clips.every((c) => clipEnd(c) <= start || c.start >= start + duration),
    );
  return free?.id ?? null;
}

/** A graphic layer with its defaults for a clip `size` big, and `values` over them. */
export function graphicLayer(
  spec: LayerSpec,
  context: ReturnType<typeof effectContext>,
): Effect | null {
  const def = effectDef(spec.type);
  if (!def) return null;
  const values = Object.fromEntries(def.params.map((p) => [p.key, paramDefault(p, context)]));
  return createEffect(spec.type, { ...values, ...spec.values });
}

/** A graphic clip's name: its first text's first line, as Premiere names them. */
export function graphicName(clip: Clip, fallback: string): string {
  const text = clip.effects.find((e) => e.type === 'graphic-text')?.params.text?.value;
  const first = typeof text === 'string' ? (text.split('\n')[0]?.trim() ?? '') : '';
  return first || fallback;
}

/**
 * Adds a graphic the size of the sequence at `start`, lasting the still
 * duration, with `layers` on it. The graphic item goes in `binId`. It
 * goes on `onTrack` when given, over what's there, or else on the first
 * free track above the pictures; null if `onTrack` is locked or not video.
 */
export function addGraphic(
  project: Project,
  sequenceId: Id,
  start: number,
  layers: readonly LayerSpec[],
  binId: Id | null,
  name = 'Graphic',
  seconds = project.settings.stillDuration,
  onTrack?: Id,
): { project: Project; clipId: Id } | null {
  let sequence = getSequence(project, sequenceId);
  if (!sequence) return null;
  const item = createGenerated(
    'graphic',
    uniqueName(project, name, binId),
    {
      width: sequence.width,
      height: sequence.height,
      rate: sequence.rate,
      duration: seconds,
      color: '#000000',
    },
    binId,
  );
  const duration = Math.max(1, secondsToFrames(seconds, sequence.rate));
  if (onTrack !== undefined && !sequence.videoTracks.some((t) => t.id === onTrack && !t.locked))
    return null;
  let trackId = onTrack ?? graphicTrack(sequence, start, duration);
  if (trackId === null) {
    const added = addTracks(sequence, 'video');
    sequence = added.sequence;
    trackId = added.ids[0] ?? null;
  }
  if (trackId === null) return null;
  const clip = createClip('video', item, sequence, { start, duration });
  const context = effectContext(addItems(project, [item]), sequence, clip);
  const effects = layers
    .map((spec) => graphicLayer(spec, context))
    .filter((e): e is Effect => e !== null);
  const placed = { ...clip, effects: [...clip.effects, ...effects] };
  const named = { ...placed, name: graphicName(placed, item.name) };
  return {
    project: putSequence(
      addItems(project, [item]),
      placeClips(sequence, [{ trackId, clip: named }], 'overwrite'),
    ),
    clipId: clip.id,
  };
}

/** Puts a layer on top of a graphic clip's; null if it's gone or on a locked track. */
export function addLayer(
  project: Project,
  sequence: Sequence,
  clipId: Id,
  spec: LayerSpec,
): { sequence: Sequence; effectId: Id } | null {
  const found = findClip(sequence, clipId);
  if (!found || found.track.locked) return null;
  const layer = graphicLayer(spec, effectContext(project, sequence, found.clip));
  if (!layer) return null;
  return {
    sequence: updateClips(sequence, [clipId], (c) => ({ ...c, effects: [...c.effects, layer] })),
    effectId: layer.id,
  };
}
