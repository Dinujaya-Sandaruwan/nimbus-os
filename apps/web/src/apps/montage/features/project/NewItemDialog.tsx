/**
 * File › New › Color Matte, Bars and Tone and the rest: the new item's
 * name and size, and a colour for a matte. It starts out matching the
 * sequence being edited.
 */
import { useId, useState } from 'react';

import { frameRateLabel } from '../../shared/time';
import { Dialog, DialogSection, NumberField } from '../../shared/ui/Dialog';
import dialogStyles from '../../shared/ui/Dialog.module.css';
import { useMontageStore } from '../../shared/store/store';
import { defaultSpec, generatorName, newGenerated } from './generated';

export function NewItemDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  const nameId = useId();
  const colorId = useId();
  const [initial] = useState(() => {
    const { project, activeSequenceId, dialog } = store.getState();
    const generator = dialog?.kind === 'new-item' ? dialog.generator : 'color-matte';
    return { generator, spec: defaultSpec(project, activeSequenceId, generator) };
  });
  const { generator } = initial;
  const [spec, setSpec] = useState(initial.spec);
  const [name, setName] = useState(generatorName(generator));

  const create = () => {
    const { project, currentBin, commit, set } = store.getState();
    const made = newGenerated(project, generator, name, spec, currentBin);
    commit(`New ${generatorName(generator)}`, made.project);
    set({ selectedItems: [made.item.id], dialog: null });
    onClose();
  };

  return (
    <Dialog title={`New ${generatorName(generator)}`} onOk={create} onCancel={onClose} width={380}>
      <div className={dialogStyles.row}>
        <label htmlFor={nameId} className={dialogStyles.label}>
          Name
        </label>
        <input
          id={nameId}
          className={dialogStyles.input}
          style={{ width: 200, textAlign: 'left' }}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </div>
      <DialogSection title="Video Settings">
        <NumberField
          label="Width"
          value={spec.width}
          min={16}
          max={8192}
          step={1}
          unit="pixels"
          onChange={(width) => {
            setSpec((s) => ({ ...s, width }));
          }}
        />
        <NumberField
          label="Height"
          value={spec.height}
          min={16}
          max={8192}
          step={1}
          unit="pixels"
          onChange={(height) => {
            setSpec((s) => ({ ...s, height }));
          }}
        />
        <div className={dialogStyles.row}>
          <span className={dialogStyles.label}>Timebase</span>
          <span>{`${frameRateLabel(spec.rate)} fps`}</span>
        </div>
        {generator === 'color-matte' && (
          <div className={dialogStyles.row}>
            <label htmlFor={colorId} className={dialogStyles.label}>
              Color
            </label>
            <input
              id={colorId}
              type="color"
              value={spec.color}
              onChange={(event) => {
                setSpec((s) => ({ ...s, color: event.target.value }));
              }}
            />
          </div>
        )}
      </DialogSection>
    </Dialog>
  );
}
