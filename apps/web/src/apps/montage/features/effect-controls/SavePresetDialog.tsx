/**
 * Effect Controls › Save Preset, as in Premiere: a name for some of a
 * clip's effects, and how their keyframes fit a clip of another length.
 * The preset lands in the Effects panel's Presets folder.
 */
import { useState } from 'react';

import { makePreset, PRESET_TYPES, type PresetType } from '../../shared/edit/presets';
import { effectDef } from '../../shared/effects/registry';
import { useEffectLibrary } from '../../shared/effects/library';
import { findClip, getSequence } from '../../shared/model/lookup';
import { useMontageStore } from '../../shared/store/store';
import { Dialog, TextField } from '../../shared/ui/Dialog';
import { Select } from '../../shared/ui/Select';
import styles from './EffectControls.module.css';

const TYPE_NOTES: Record<PresetType, string> = {
  scale: 'Keyframes stretch or squeeze to the length of the clip it’s applied to.',
  'anchor-in': 'Keyframes keep their distance from the clip’s in point.',
  'anchor-out': 'Keyframes keep their distance from the clip’s out point.',
};

export function SavePresetDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  // The clip and effects as they were when asked for.
  const [saved] = useState(() => {
    const { project, activeSequenceId, dialog } = store.getState();
    const sequence = getSequence(project, activeSequenceId);
    if (dialog?.kind !== 'save-preset' || !sequence) return null;
    const found = findClip(sequence, dialog.clipId);
    if (!found) return null;
    const effects = found.clip.effects.filter((e) => dialog.effectIds.includes(e.id));
    return effects.length ? { sequence, ...found, effects } : null;
  });
  const [name, setName] = useState(() => {
    const [first, ...rest] = saved?.effects ?? [];
    const only = first && !rest.length ? effectDef(first.type) : null;
    return only ? `${only.name} Preset` : 'Custom Preset';
  });
  const [type, setType] = useState<PresetType>('scale');

  if (!saved) {
    return (
      <Dialog title="Save Preset" onOk={onClose} onCancel={onClose} noCancel>
        The clip’s effects are no longer there to save.
      </Dialog>
    );
  }

  const save = () => {
    const preset = makePreset(
      name.trim() || 'Custom Preset',
      type,
      saved.track.kind,
      saved.effects,
      saved.clip,
      saved.sequence,
    );
    useEffectLibrary.getState().addPreset(preset);
    onClose();
  };

  return (
    <Dialog title="Save Preset" onOk={save} onCancel={onClose} width={400}>
      <TextField label="Name" value={name} onChange={setName} />
      <Select label="Type" value={type} options={PRESET_TYPES} onChange={setType} />
      <p className={styles.note}>{TYPE_NOTES[type]}</p>
    </Dialog>
  );
}
