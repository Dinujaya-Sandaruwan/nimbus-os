/** A link on the words selected, or on all of the selected box's words. */
import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Field } from '@/components/office/DialogFields';

import { applyText, currentFormat } from '../../shared/store/ops';
import { useSlidesApi } from '../../shared/store/store';

import styles from './Link.module.css';

/** What's typed, as an address a browser can open. */
export function linkAddress(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed;
  return trimmed.includes('@') && !trimmed.includes('/')
    ? `mailto:${trimmed}`
    : `https://${trimmed}`;
}

export function LinkDialog({ onClose }: { onClose: () => void }) {
  const store = useSlidesApi();
  const id = useId();
  const [existing] = useState(() => currentFormat(store.getState())?.link);
  const [address, setAddress] = useState(existing ?? '');
  const set = (link: string | undefined) => {
    applyText(store, { kind: 'run', props: { link } }, 'Link');
    onClose();
  };
  return (
    <Dialog
      title="Insert Link"
      width={380}
      okLabel="OK"
      onCancel={onClose}
      onOk={() => {
        const link = linkAddress(address);
        if (link) set(link);
        else onClose();
      }}
      extra={
        existing ? <DialogButton onClick={() => set(undefined)}>Remove Link</DialogButton> : null
      }
    >
      <Field label="Address" htmlFor={id}>
        <input
          id={id}
          className={styles.input}
          autoFocus
          placeholder="https://"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
      </Field>
    </Dialog>
  );
}
