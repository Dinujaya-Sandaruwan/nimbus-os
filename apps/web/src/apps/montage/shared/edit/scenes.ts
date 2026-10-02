/**
 * Scene Edit Detection's edits, once the scene changes in each clip's
 * source are found: cut the clip (and its linked audio) at each one, mark
 * each with a clip marker, and add a subclip of each scene to the bin.
 */
import { newId } from '../model/create';
import { addItems, uniqueName } from '../model/items';
import { allClips, clipEnd, clipSourceSpan, findClip, getSource } from '../model/lookup';
import type { Clip, Id, MediaItem, Project, Sequence } from '../model/types';
import { createMarker } from './markers';
import { splitClipsAt } from './points';
import { updateClips } from './sequence';

export interface SceneChoice {
  cut: boolean;
  markers: boolean;
  subclips: boolean;
}

/** The source seconds a clip covers, first to last, whichever way it plays. */
export function sceneSpan(clip: Clip, sequence: Sequence): { from: number; to: number } {
  return { from: clip.sourceIn, to: clip.sourceIn + clipSourceSpan(clip, sequence) };
}

/** The sequence frames inside the clip where it reaches source seconds `times`. */
export function cutFrames(clip: Clip, sequence: Sequence, times: readonly number[]): number[] {
  if (clip.speed <= 0) return [];
  const { from, to } = sceneSpan(clip, sequence);
  const perSecond = sequence.rate.num / sequence.rate.den;
  const frames = times.map((time) => {
    const into = clip.reversed ? to - time : time - from;
    return clip.start + Math.round((into / clip.speed) * perSecond);
  });
  return [...new Set(frames)]
    .filter((frame) => frame > clip.start && frame < clipEnd(clip))
    .sort((a, b) => a - b);
}

/** Cuts the clip and the clips linked to it at `frames`. */
function cutWithLinks(sequence: Sequence, clipId: Id, frames: readonly number[]): Sequence {
  let next = sequence;
  // From the last cut back, so the clip keeps its id for the ones before.
  for (const frame of [...frames].reverse()) {
    const clip = findClip(next, clipId)?.clip;
    if (!clip) break;
    const ids = allClips(next)
      .filter(({ clip: c }) => c.id === clip.id || (clip.linkId && c.linkId === clip.linkId))
      .map(({ clip: c }) => c.id);
    next = splitClipsAt(next, frame, ids);
  }
  return next;
}

/** A subclip of each scene of the clip's media, named after it and numbered. */
function sceneSubclips(
  project: Project,
  clip: Clip,
  sequence: Sequence,
  times: readonly number[],
): MediaItem[] {
  const item = getSource(project, clip.sourceId);
  if (item?.kind !== 'media') return [];
  const { from, to } = sceneSpan(clip, sequence);
  const edges = [from, ...times.filter((t) => t > from && t < to), to];
  const made: MediaItem[] = [];
  let named = project;
  for (let i = 0; i + 1 < edges.length; i++) {
    const [start = from, end = to] = [edges[i], edges[i + 1]];
    const name = uniqueName(
      named,
      `${clip.name} Scene ${String(i + 1).padStart(2, '0')}`,
      item.binId,
    );
    const subclip: MediaItem = {
      ...item,
      id: newId(),
      name,
      range: { start, end },
      inPoint: null,
      outPoint: null,
      markers: [],
    };
    made.push(subclip);
    named = addItems(named, [subclip]);
  }
  return made;
}

/**
 * The project with each clip in `found` (clip id to the source seconds
 * its scenes change at) cut, marked or subclipped as `choice` says.
 */
export function applyScenes(
  project: Project,
  sequence: Sequence,
  found: ReadonlyMap<Id, readonly number[]>,
  choice: SceneChoice,
): { project: Project; sequence: Sequence } {
  let next = sequence;
  let subclips: MediaItem[] = [];
  for (const [clipId, times] of found) {
    const clip = findClip(next, clipId)?.clip;
    if (!clip || !times.length) continue;
    const { from, to } = sceneSpan(clip, sequence);
    const inside = times.filter((t) => t > from && t < to);
    if (choice.subclips)
      subclips = [
        ...subclips,
        ...sceneSubclips(addItems(project, subclips), clip, sequence, inside),
      ];
    if (choice.markers)
      next = updateClips(next, [clipId], (c) => ({
        ...c,
        markers: [...c.markers, ...inside.map((t) => createMarker(t))].sort(
          (a, b) => a.time - b.time,
        ),
      }));
    if (choice.cut) next = cutWithLinks(next, clipId, cutFrames(clip, sequence, inside));
  }
  return { project: addItems(project, subclips), sequence: next };
}
