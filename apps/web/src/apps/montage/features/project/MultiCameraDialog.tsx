/**
 * Create Multi-Camera Source Sequence: how the selected video files line
 * up, and whose sound to use. The new sequence opens in the Source
 * monitor, ready to cut into a sequence and switch between its angles.
 */
import { useId, useState } from 'react';

import { useMontageStore } from '../../shared/store/store';
import { Dialog, DialogSection } from '../../shared/ui/Dialog';
import dialogStyles from '../../shared/ui/Dialog.module.css';
import { cameraSources, multiCameraSequence, type CameraSync } from './multicam';

const SYNCS: { value: CameraSync; label: string }[] = [
  { value: 'in', label: 'In Points' },
  { value: 'out', label: 'Out Points' },
  { value: 'marker', label: 'Clip Marker' },
];

export function MultiCameraDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  const syncId = useId();
  const audioId = useId();
  const [items] = useState(() => {
    const { project, dialog } = store.getState();
    return cameraSources(project, dialog?.kind === 'multi-camera-source' ? dialog.itemIds : []);
  });
  const [sync, setSync] = useState<CameraSync>('in');
  const [audioCamera, setAudioCamera] = useState(0);

  const create = () => {
    const state = store.getState();
    const { project, sequence } = multiCameraSequence(state.project, items, { sync, audioCamera });
    state.commit('Create Multi-Camera Source Sequence', project);
    state.set({ selectedItems: [sequence.id], source: { itemId: sequence.id, time: 0 } });
    onClose();
  };

  return (
    <Dialog
      title="Create Multi-Camera Source Sequence"
      onOk={create}
      onCancel={onClose}
      okDisabled={items.length < 2}
      width={420}
    >
      <DialogSection title="Synchronize Point">
        <div className={dialogStyles.row}>
          <label htmlFor={syncId} className={dialogStyles.label}>
            Sync by
          </label>
          <select
            id={syncId}
            className={dialogStyles.select}
            value={sync}
            onChange={(event) => {
              const value = SYNCS.find((s) => s.value === event.target.value)?.value;
              if (value) setSync(value);
            }}
          >
            {SYNCS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </DialogSection>
      <DialogSection title="Audio">
        <div className={dialogStyles.row}>
          <label htmlFor={audioId} className={dialogStyles.label}>
            Sequence audio
          </label>
          <select
            id={audioId}
            className={dialogStyles.select}
            value={audioCamera}
            onChange={(event) => {
              setAudioCamera(Number(event.target.value));
            }}
          >
            {items.map((item, i) => (
              <option key={item.id} value={i} disabled={!item.info.hasAudio}>
                {`Camera ${String(i + 1)}: ${item.name}`}
              </option>
            ))}
          </select>
        </div>
      </DialogSection>
    </Dialog>
  );
}
