/**
 * Audio Clip Mixer edits: the Volume level and Panner balance of the clip
 * under the playhead on a track, set at the playhead so animated ones get
 * a keyframe there. Dragging a fader or knob is one History step.
 */
import { putSequence } from '../edit/sequence';
import { updateParam } from '../edit/effects';
import { setValue, toggleAnimation } from '../effects/keyframes';
import { clipAt, findClip, findTrack } from '../model/lookup';
import type { Clip, Id, Param, Sequence } from '../model/types';
import { effectOf } from '../render/params';
import type { MontageStore } from '../store/store';
import { clipTime } from './effects';
import { active, commitSequence } from './sequence';

/** The clip settings the Clip Mixer works: the Volume level and the Panner balance. */
export type ClipMix = 'level' | 'balance';

const SETTINGS: Record<ClipMix, { type: string; label: string }> = {
  level: { type: 'volume', label: 'Clip Volume' },
  balance: { type: 'panner', label: 'Clip Pan' },
};

/** The clip on a track at the playhead, which that track's Clip Mixer strip works. */
export function mixedClip(sequence: Sequence, trackId: Id, playhead: number): Clip | null {
  const track = findTrack(sequence, trackId);
  return track?.kind === 'audio' ? clipAt(track, playhead) : null;
}

/** Changes one clip setting with `fn`, given its param and the playhead's time in the clip. */
function withSetting(
  sequence: Sequence,
  clipId: Id,
  setting: ClipMix,
  playhead: number,
  fn: (param: Param, time: number) => Param,
): Sequence {
  const clip = findClip(sequence, clipId)?.clip;
  const effect = clip && effectOf(clip, SETTINGS[setting].type);
  if (!clip || !effect) return sequence;
  const time = clipTime(clip, sequence, playhead);
  return updateParam(sequence, clipId, effect.id, setting, 0, (param) => fn(param, time));
}

/** Sets a clip's level (dB) or balance (-100 to 100) at the playhead. */
export function setClipMix(store: MontageStore, clipId: Id, setting: ClipMix, value: number): void {
  const c = active(store);
  if (!c) return;
  const next = withSetting(c.sequence, clipId, setting, c.view.playhead, (p, t) =>
    setValue(p, value, t),
  );
  commitSequence(store, SETTINGS[setting].label, next);
}

/**
 * Starts a fader or knob drag on a clip: each call sets the value at the
 * playhead as it is then, so dragging during playback writes keyframes
 * along an animated setting. All of it is one History step.
 */
export function dragClipMix(
  store: MontageStore,
  clipId: Id,
  setting: ClipMix,
): (value: number) => void {
  let first = true;
  return (value) => {
    const c = active(store);
    if (!c) return;
    const next = withSetting(c.sequence, clipId, setting, c.view.playhead, (p, t) =>
      setValue(p, value, t),
    );
    if (next === c.sequence) return;
    c.state.commit(SETTINGS[setting].label, putSequence(c.state.project, next), {
      amend: !first,
    });
    first = false;
  };
}

/** Turns keyframing of a clip's level on (with a keyframe at the playhead) or off. */
export function toggleClipKeyframes(store: MontageStore, clipId: Id, setting: ClipMix): void {
  const c = active(store);
  if (!c) return;
  const next = withSetting(c.sequence, clipId, setting, c.view.playhead, toggleAnimation);
  commitSequence(store, 'Clip Keyframes', next);
}
