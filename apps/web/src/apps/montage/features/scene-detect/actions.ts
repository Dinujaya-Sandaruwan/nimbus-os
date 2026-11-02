/**
 * Clip › Scene Edit Detection: looks through the selected video clips for
 * scene changes, then cuts, marks or subclips them in one History step.
 */
import { active, selectedClipIds } from '../../shared/commands/sequence';
import { applyScenes, sceneSpan, type SceneChoice } from '../../shared/edit/scenes';
import { putSequence } from '../../shared/edit/sequence';
import { detectScenes } from '../../shared/media/scenes';
import { findClip, getSource } from '../../shared/model/lookup';
import type { Clip, Id, MediaItem, Sequence } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';

export interface SceneTarget {
  clip: Clip;
  item: MediaItem;
}

/** The selected clips there are pictures to look through: moving video, playing forwards or back. */
export function sceneTargets(store: MontageStore): SceneTarget[] {
  const context = active(store);
  if (!context) return [];
  const { project } = context.state;
  return selectedClipIds(context).flatMap((id) => {
    const ref = findClip(context.sequence, id);
    const item = ref && getSource(project, ref.clip.sourceId);
    if (ref?.track.kind !== 'video' || item?.kind !== 'media') return [];
    if (!item.info.hasVideo || item.info.still || ref.clip.speed <= 0) return [];
    return [{ clip: ref.clip, item }];
  });
}

/** Each target's scene changes, in source seconds; `onProgress` hears 0 to 1 over all of them. */
export async function findScenes(
  targets: readonly SceneTarget[],
  sequence: Sequence,
  onProgress: (done: number) => void,
  signal: AbortSignal,
): Promise<Map<Id, number[]>> {
  const found = new Map<Id, number[]>();
  const spans = targets.map(({ clip }) => sceneSpan(clip, sequence));
  const total = spans.reduce((sum, { from, to }) => sum + (to - from), 0) || 1;
  let before = 0;
  for (const [i, { clip, item }] of targets.entries()) {
    const span = spans[i];
    if (!span) continue;
    const length = span.to - span.from;
    const times = await detectScenes(item.path, span.from, span.to, {
      signal,
      onProgress: (done) => {
        onProgress((before + done * length) / total);
      },
    });
    found.set(clip.id, times);
    before += length;
  }
  return found;
}

/** Applies what was found; false when there was nothing to do. */
export function commitScenes(
  store: MontageStore,
  found: ReadonlyMap<Id, readonly number[]>,
  choice: SceneChoice,
): boolean {
  const context = active(store);
  if (!context || ![...found.values()].some((times) => times.length)) return false;
  const next = applyScenes(context.state.project, context.sequence, found, choice);
  context.state.commit('Scene Edit Detection', putSequence(next.project, next.sequence));
  return true;
}
