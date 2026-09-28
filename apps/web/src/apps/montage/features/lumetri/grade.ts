/**
 * What the Lumetri Color panel edits: the selected clip's Lumetri Color
 * effect, added the first time a setting is touched, as Premiere does. The
 * colour wheels turn a point on the wheel into a tint and back.
 */
import { applyEffect } from '../../shared/edit/effects';
import { findClip } from '../../shared/model/lookup';
import type { Clip, Effect, Id, Project, Sequence } from '../../shared/model/types';

export const LUMETRI = 'lumetri';

/** The clip's first Lumetri Color, which the panel shows. */
export function lumetriOf(clip: Clip): Effect | null {
  return clip.effects.find((e) => e.type === LUMETRI) ?? null;
}

/** The sequence with a Lumetri Color on the clip, and that effect's id; null if it can't take one. */
export function withLumetri(
  project: Project,
  sequence: Sequence,
  clipId: Id,
): { sequence: Sequence; effectId: Id } | null {
  const clip = findClip(sequence, clipId)?.clip;
  if (!clip) return null;
  const existing = lumetriOf(clip);
  if (existing) return { sequence, effectId: existing.id };
  const next = applyEffect(project, sequence, [clipId], LUMETRI);
  const added = findClip(next, clipId)?.clip;
  const effect = added && lumetriOf(added);
  return effect ? { sequence: next, effectId: effect.id } : null;
}

/** A point on a wheel, `angle` in turns clockwise from the right, `radius` 0 (centre) to 1. */
export interface WheelPoint {
  angle: number;
  radius: number;
}

/** The tint at a point: its hue, as strong as it is far from the centre. White is none. */
export function wheelColor({ angle, radius }: WheelPoint): [number, number, number] {
  const s = Math.min(1, Math.max(0, radius));
  const h = (((angle % 1) + 1) % 1) * 6;
  const channel = (n: number) => {
    const k = (n + h) % 6;
    return 1 - s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [channel(5), channel(3), channel(1)];
}

/** Where a tint sits on the wheel. */
export function wheelPoint(rgb: readonly number[]): WheelPoint {
  const [r = 1, g = 1, b = 1] = rgb;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (max <= 0 || d === 0) return { angle: 0, radius: 0 };
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { angle: (h / 6 + 1) % 1, radius: d / max };
}
