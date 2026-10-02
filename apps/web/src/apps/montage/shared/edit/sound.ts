/**
 * Essential Sound, as in Premiere: audio clips tagged as dialogue, music,
 * sound effects or ambience, and their gain set so each plays at the
 * loudness its kind should.
 */
import type { Id, Sequence, SoundType } from '../model/types';
import { clampGain } from './gain';
import { updateClips } from './sequence';

export const SOUND_TYPES: readonly SoundType[] = ['dialogue', 'music', 'sfx', 'ambience'];

export const SOUND_LABELS: Record<SoundType, string> = {
  dialogue: 'Dialogue',
  music: 'Music',
  sfx: 'SFX',
  ambience: 'Ambience',
};

/** Integrated loudness each kind of audio is matched to, in LUFS. */
export const LOUDNESS_TARGETS: Record<SoundType, number> = {
  dialogue: -23,
  music: -25,
  sfx: -21,
  ambience: -30,
};

export function setSoundType(sequence: Sequence, ids: readonly Id[], type: SoundType | null) {
  return updateClips(sequence, ids, (clip) =>
    clip.soundType === type ? clip : { ...clip, soundType: type },
  );
}

/**
 * Auto-Match: sets each clip's gain so it plays at its kind's target.
 * `loudness` is each clip's integrated loudness in LUFS before gain;
 * silent, unmeasured and untagged clips keep theirs.
 */
export function matchLoudness(
  sequence: Sequence,
  ids: readonly Id[],
  loudness: ReadonlyMap<Id, number>,
  targets: Record<SoundType, number> = LOUDNESS_TARGETS,
): Sequence {
  return updateClips(sequence, ids, (clip) => {
    const measured = loudness.get(clip.id);
    if (!clip.soundType || measured === undefined || !Number.isFinite(measured)) return clip;
    const gain = clampGain(targets[clip.soundType] - measured);
    return gain === clip.gain ? clip : { ...clip, gain };
  });
}
