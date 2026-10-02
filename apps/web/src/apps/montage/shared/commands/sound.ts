/**
 * Essential Sound on the active sequence: tagging the selected audio,
 * Auto-Match, and ducking music, each one History step. Loudness comes
 * from each file's measured power (see media/loudness.ts), read ahead.
 */
import { duckedLevel, soundingRegions, type Ducking, type LevelAt } from '../edit/ducking';
import { updateParam } from '../edit/effects';
import { matchLoudness, setSoundType } from '../edit/sound';
import { integratedLoudness } from '../media/loudness';
import { getPeaks } from '../media/waveform';
import { clipSourceSpan, getMedia } from '../model/lookup';
import type { Clip, Id, Project, Sequence, SoundType } from '../model/types';
import { effectOf } from '../render/params';
import type { MontageStore } from '../store/store';
import { gainTargets } from './gain';
import { active, commitSequence } from './sequence';

/** Each source's measured power, by source id; sources without audio are left out. */
export async function sourcePower(
  project: Project,
  clips: readonly Clip[],
): Promise<Map<Id, Float32Array>> {
  const out = new Map<Id, Float32Array>();
  const ids = new Set(clips.map((c) => c.sourceId));
  await Promise.all(
    [...ids].map(async (id) => {
      const media = getMedia(project, id);
      if (!media) return;
      const peaks = await getPeaks(media.path).catch(() => null);
      if (peaks?.loudness) out.set(id, peaks.loudness);
    }),
  );
  return out;
}

/** Each clip's integrated loudness in LUFS, before gain, over the source it plays. */
export function clipLoudness(
  sequence: Sequence,
  clips: readonly Clip[],
  power: ReadonlyMap<Id, Float32Array>,
): Map<Id, number> {
  const out = new Map<Id, number>();
  for (const clip of clips) {
    const p = power.get(clip.sourceId);
    if (p) {
      const end = clip.sourceIn + clipSourceSpan(clip, sequence);
      out.set(clip.id, integratedLoudness(p, clip.sourceIn, end));
    }
  }
  return out;
}

/** Short-term loudness (400 ms around `time`) read from measured power. */
export function levelFrom(power: ReadonlyMap<Id, Float32Array>): LevelAt {
  return (clip, time) => {
    const p = power.get(clip.sourceId);
    return p ? integratedLoudness(p, time - 0.2, time + 0.2) : -Infinity;
  };
}

/** Every audio clip in the sequence. */
export function audioClips(sequence: Sequence): Clip[] {
  return sequence.audioTracks.flatMap((t) => t.clips);
}

/** Tags the selected audio (and audio linked to selected video) as a kind, or clears it. */
export function tagSound(store: MontageStore, type: SoundType | null): void {
  const c = active(store);
  if (!c) return;
  const ids = gainTargets(c.sequence, c.state.selectedClips).map((r) => r.clip.id);
  commitSequence(
    store,
    type ? 'Set Audio Type' : 'Clear Audio Type',
    setSoundType(c.sequence, ids, type),
  );
}

/** Auto-Match: sets the selected clips' gain to their kinds' loudness targets. */
export function autoMatch(store: MontageStore, loudness: ReadonlyMap<Id, number>): void {
  const c = active(store);
  if (!c) return;
  const ids = gainTargets(c.sequence, c.state.selectedClips).map((r) => r.clip.id);
  commitSequence(store, 'Auto-Match Loudness', matchLoudness(c.sequence, ids, loudness));
}

/** The music clips ducking acts on: the selected ones, or all of them with none selected. */
export function duckTargets(sequence: Sequence, selected: readonly Id[]): Clip[] {
  const chosen = gainTargets(sequence, selected)
    .map((r) => r.clip)
    .filter((c) => c.soundType === 'music');
  return chosen.length ? chosen : audioClips(sequence).filter((c) => c.soundType === 'music');
}

/** Writes Volume keyframes into the music clips so they dip under the other kinds. */
export function generateDucking(store: MontageStore, ducking: Ducking, levelAt: LevelAt): void {
  const c = active(store);
  if (!c) return;
  const regions = soundingRegions(c.sequence, ducking, levelAt);
  const targets = new Set(duckTargets(c.sequence, c.state.selectedClips).map((clip) => clip.id));
  let next = c.sequence;
  for (const clip of audioClips(c.sequence)) {
    const volume = targets.has(clip.id) ? effectOf(clip, 'volume') : undefined;
    const level = volume?.params.level ?? { value: 0, keyframes: null };
    const ducked = duckedLevel(clip, c.sequence, level, regions, ducking);
    // Only clips whose level changes, so generating again with nothing new adds no History step.
    if (volume && JSON.stringify(ducked) !== JSON.stringify(level))
      next = updateParam(next, clip.id, volume.id, 'level', 0, () => ducked);
  }
  commitSequence(store, 'Generate Ducking Keyframes', next);
}
