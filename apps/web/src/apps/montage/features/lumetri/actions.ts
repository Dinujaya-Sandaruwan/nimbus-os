/**
 * The Lumetri Color panel's edits. Touching a setting on a clip without a
 * Lumetri Color adds one first, as its own History step; a drag of a
 * slider or wheel is then one step.
 */
import { active, commitEdit, dragEdit } from '../../shared/commands/sequence';
import { setEffectEnabled, setParam, updateParam } from '../../shared/edit/effects';
import { param } from '../../shared/model/create';
import type { Id, ParamValue } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';
import type { ParamDef } from '../../shared/effects/types';
import { withLumetri } from './grade';

/** The clip's Lumetri Color, added if it has none. */
function ensureLumetri(store: MontageStore, clipId: Id): Id | null {
  const context = active(store);
  if (!context) return null;
  const found = withLumetri(context.state.project, context.sequence, clipId);
  if (!found) return null;
  commitEdit(store, 'Apply Lumetri Color', () => found.sequence);
  return found.effectId;
}

/** Sets a setting at `time` (clip source seconds), keyframing it there if it's animated. */
export function setLumetri(
  store: MontageStore,
  clipId: Id,
  def: ParamDef,
  value: ParamValue,
  time: number,
): void {
  const effectId = ensureLumetri(store, clipId);
  if (!effectId) return;
  commitEdit(store, `Change ${def.name}`, (s) =>
    setParam(s, clipId, effectId, def.key, value, time),
  );
}

/** Starts dragging a setting; call the result with each new value. */
export function dragLumetri(store: MontageStore, clipId: Id, def: ParamDef, time: number) {
  const effectId = ensureLumetri(store, clipId);
  const edit = dragEdit(store, `Change ${def.name}`);
  return (value: ParamValue) => {
    if (effectId) edit((s) => setParam(s, clipId, effectId, def.key, value, time));
  };
}

/** Puts a section's settings back to their defaults, dropping their keyframes. */
export function resetSection(
  store: MontageStore,
  clipId: Id,
  effectId: Id,
  title: string,
  params: readonly ParamDef[],
): void {
  commitEdit(store, `Reset ${title}`, (s) =>
    params.reduce((next, def) => {
      const value = typeof def.default === 'function' ? null : def.default;
      return value === null
        ? next
        : updateParam(next, clipId, effectId, def.key, value, () => param(value));
    }, s),
  );
}

export function setLumetriEnabled(
  store: MontageStore,
  clipId: Id,
  effectId: Id,
  enabled: boolean,
): void {
  commitEdit(store, enabled ? 'Enable Effect' : 'Disable Effect', (s) =>
    setEffectEnabled(s, clipId, effectId, enabled),
  );
}
