/**
 * Cutting between the angles of multi-camera clips: Clip › Multi-Camera
 * on the selected clips, and the Program monitor's Multi-Camera view,
 * which cuts at the playhead and switches while playing.
 */
import { cameraCount } from '../model/cameras';
import { clipEnd, getSource } from '../model/lookup';
import type { Clip, Id, Project, Sequence } from '../model/types';
import { splitClipsAt } from './points';
import { mapTracks, updateClips } from './sequence';

/** The video clips among `ids` that play a multi-camera sequence. */
export function multiCameraClips(project: Project, sequence: Sequence, ids: readonly Id[]): Clip[] {
  const wanted = new Set(ids);
  return sequence.videoTracks.flatMap((track) =>
    track.clips.filter((c) => wanted.has(c.id) && cameraCount(getSource(project, c.sourceId)) > 0),
  );
}

/** The angle count shared by the clips' sequences, the fewest if they differ. */
export function cameraChoices(project: Project, clips: readonly Clip[]): number {
  const counts = clips.map((c) => cameraCount(getSource(project, c.sourceId)));
  return counts.length ? Math.min(...counts) : 0;
}

/** Switches multi-camera clips among `ids` to `camera` (0 for Camera 1). */
export function setCamera(
  project: Project,
  sequence: Sequence,
  ids: readonly Id[],
  camera: number,
): Sequence {
  const clips = multiCameraClips(project, sequence, ids).filter((c) => (c.camera ?? 0) !== camera);
  return updateClips(
    sequence,
    clips.map((c) => c.id),
    (clip) => ({ ...clip, camera }),
  );
}

/**
 * The multi-camera clip at frame `at` that the Multi-Camera view shows:
 * the one on the highest unlocked video track that has one.
 */
export function multiCameraClipAt(project: Project, sequence: Sequence, at: number): Clip | null {
  for (let i = sequence.videoTracks.length - 1; i >= 0; i--) {
    const track = sequence.videoTracks[i];
    if (!track || track.locked) continue;
    const clip = track.clips.find((c) => c.start <= at && at < clipEnd(c));
    if (clip && cameraCount(getSource(project, clip.sourceId)) > 0) return clip;
  }
  return null;
}

/**
 * Switches to `camera` at frame `at`: the multi-camera clip there is cut
 * (its sound left whole) and the part from `at` on shows that angle.
 * With `cut` false, the whole clip switches instead, as a click on an
 * angle does while stopped.
 */
export function switchCameraAt(
  project: Project,
  sequence: Sequence,
  at: number,
  camera: number,
  cut: boolean,
): Sequence {
  const clip = multiCameraClipAt(project, sequence, at);
  if (!clip || (clip.camera ?? 0) === camera) return sequence;
  if (!cut || at === clip.start) return setCamera(project, sequence, [clip.id], camera);
  const split = splitClipsAt(sequence, at, [clip.id]);
  return mapTracks(split, (track) => {
    const right = track.clips.find((c) => c.start === at && c.sourceId === clip.sourceId);
    if (!right || !track.clips.some((c) => c.id === clip.id)) return track;
    return { ...track, clips: track.clips.map((c) => (c === right ? { ...c, camera } : c)) };
  });
}
