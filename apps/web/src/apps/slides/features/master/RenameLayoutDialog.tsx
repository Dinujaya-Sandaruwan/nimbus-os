/** A layout's new name. */
import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';

import { isLayout } from '../../shared/model/resolve';
import { currentSurface, useSlidesApi } from '../../shared/store/store';

import styles from './Master.module.css';
import { renameLayout } from './masterOps';

export function RenameLayoutDialog({ onClose }: { onClose: () => void }) {
  const store = useSlidesApi();
  const [surface] = useState(() => currentSurface(store.getState()));
  const [name, setName] = useState(isLayout(surface) ? surface.name : '');
  const trimmed = name.trim();
  return (
    <Dialog
      title="Rename Layout"
      width={300}
      onCancel={onClose}
      onOk={() => {
        if (trimmed) {
          store
            .getState()
            .commit((deck) => renameLayout(deck, surface.id, trimmed), 'Rename Layout');
        }
        onClose();
      }}
    >
      <label className={styles.rename}>
        Layout name
        <input autoFocus value={name} onChange={(event) => setName(event.target.value)} />
      </label>
    </Dialog>
  );
}
