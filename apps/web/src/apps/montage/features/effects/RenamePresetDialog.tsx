/** The Effects panel's Rename for a saved effect preset. */
import { useState } from 'react';

import { useEffectLibrary } from '../../shared/effects/library';
import { useMontageStore } from '../../shared/store/store';
import { Dialog, TextField } from '../../shared/ui/Dialog';

export function RenamePresetDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  const [preset] = useState(() => {
    const { dialog } = store.getState();
    const id = dialog?.kind === 'rename-preset' ? dialog.presetId : null;
    return useEffectLibrary.getState().presets.find((p) => p.id === id) ?? null;
  });
  const [name, setName] = useState(preset?.name ?? '');

  if (!preset) {
    return (
      <Dialog title="Rename Preset" onOk={onClose} onCancel={onClose} noCancel>
        The preset has been deleted.
      </Dialog>
    );
  }

  const rename = () => {
    if (name.trim()) useEffectLibrary.getState().renamePreset(preset.id, name.trim());
    onClose();
  };

  return (
    <Dialog title="Rename Preset" onOk={rename} onCancel={onClose} okDisabled={!name.trim()}>
      <TextField label="Name" value={name} onChange={setName} />
    </Dialog>
  );
}
