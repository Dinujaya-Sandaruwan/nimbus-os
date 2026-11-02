/**
 * Nest: moves clips into a new sequence and puts that sequence back in
 * their place as a single clip (plus its linked audio when they had sound).
 */
import { createClip, createSequence, newId } from '../model/create';
import { addItems, uniqueName } from '../model/items';
import { allClips, clipEnd } from '../model/lookup';
import type { Id, Project, Sequence, Track } from '../model/types';
import { placeClips, type Placement } from './place';
import { putSequence, removeClips } from './sequence';

export function nestClips(
  project: Project,
  sequence: Sequence,
  ids: readonly Id[],
): { project: Project; nested: Sequence; ids: Id[] } | null {
  const wanted = new Set(ids);
  const refs = allClips(sequence).filter((r) => wanted.has(r.clip.id) && !r.track.locked);
  if (!refs.length) return null;
  const from = Math.min(...refs.map((r) => r.clip.start));
  const to = Math.max(...refs.map((r) => clipEnd(r.clip)));
  const moved = new Set(refs.map((r) => r.clip.id));
  // The nest keeps each clip on the same-numbered track.
  const inner = (list: Track[]) =>
    list.map((track) => ({
      ...track,
      id: newId(),
      locked: false,
      clips: track.clips
        .filter((c) => moved.has(c.id))
        .map((c) => ({ ...c, start: c.start - from })),
    }));
  const base = createSequence(
    uniqueName(project, 'Nested Sequence', sequence.binId),
    {
      width: sequence.width,
      height: sequence.height,
      rate: sequence.rate,
      sampleRate: sequence.sampleRate,
    },
    sequence.binId,
    { video: 0, audio: 0 },
  );
  const nested: Sequence = {
    ...base,
    videoTracks: inner(sequence.videoTracks),
    audioTracks: inner(sequence.audioTracks),
  };
  const lowest = (kind: 'video' | 'audio') => {
    const list = kind === 'video' ? sequence.videoTracks : sequence.audioTracks;
    return list.find((t) => refs.some((r) => r.track.id === t.id));
  };
  const video = lowest('video');
  const audio = lowest('audio');
  const linkId = video && audio ? newId() : null;
  const placement = { start: from, duration: to - from, linkId };
  const placements: Placement[] = [
    ...(video
      ? [{ trackId: video.id, clip: createClip('video', nested, sequence, placement) }]
      : []),
    ...(audio
      ? [{ trackId: audio.id, clip: createClip('audio', nested, sequence, placement) }]
      : []),
  ];
  const outer = placeClips(removeClips(sequence, [...moved]), placements, 'overwrite');
  return {
    project: putSequence(addItems(project, [nested]), outer),
    nested,
    ids: placements.map((p) => p.clip.id),
  };
}
