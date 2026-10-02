/**
 * Clip › Audio Gain on the active sequence: which clips it changes (the
 * selected audio clips and the audio linked to selected video), their
 * peaks, and applying a change.
 */
import { changeGain, peakDb, type GainChange } from '../edit/gain';
import { getPeaks } from '../media/waveform';
import { clipSourceSpan, findClip, getMedia, linkedClips, type ClipRef } from '../model/lookup';
import type { Id, Project, Sequence } from '../model/types';
import type { MontageStore } from '../store/store';
import { active, commitSequence } from './sequence';

/** The audio clips Audio Gain acts on. */
export function gainTargets(sequence: Sequence, selected: readonly Id[]): ClipRef[] {
  const seen = new Set<Id>();
  const out: ClipRef[] = [];
  const add = (ref: ClipRef) => {
    if (ref.track.kind !== 'audio' || seen.has(ref.clip.id)) return;
    seen.add(ref.clip.id);
    out.push(ref);
  };
  for (const id of selected) {
    const ref = findClip(sequence, id);
    if (!ref) continue;
    add(ref);
    if (ref.track.kind === 'video') linkedClips(sequence, ref.clip).forEach(add);
  }
  return out;
}

/** Each clip's loudest source peak in dBFS, before gain; clips with no media are left out. */
export async function clipPeaks(
  project: Project,
  sequence: Sequence,
  refs: readonly ClipRef[],
): Promise<Map<Id, number>> {
  const out = new Map<Id, number>();
  await Promise.all(
    refs.map(async ({ clip }) => {
      const media = getMedia(project, clip.sourceId);
      if (!media) return;
      const peaks = await getPeaks(media.path).catch(() => null);
      if (!peaks) return;
      out.set(
        clip.id,
        peakDb(peaks, clip.sourceIn, clip.sourceIn + clipSourceSpan(clip, sequence)),
      );
    }),
  );
  return out;
}

export function applyGain(
  store: MontageStore,
  change: GainChange,
  peaks: ReadonlyMap<Id, number>,
): void {
  const context = active(store);
  if (!context) return;
  const ids = gainTargets(context.sequence, context.state.selectedClips).map((r) => r.clip.id);
  commitSequence(store, 'Audio Gain', changeGain(context.sequence, ids, change, peaks));
}
