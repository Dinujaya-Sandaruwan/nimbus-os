import { useEffect, useRef, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';

import { activeEditor, useWriter } from '../../shared/editor/store';
import type { PictureAttrs } from '../../shared/model/picture';

import styles from './Pictures.module.css';
import { pictureAt, setPicture } from './pictureCommands';

export const ALT_TEXT_DIALOG = 'picture-alt-text';

/** Picture Format ▸ Alt Text: what a screen reader says for the picture. */
export function AltTextDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.run);
  const picture = useWriter(
    (state) => pictureAt(activeEditor(state))?.node.attrs as PictureAttrs | undefined,
  );
  const [text, setText] = useState(picture?.alt ?? '');
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);
  useEffect(() => {
    if (!picture) onClose();
  }, [picture, onClose]);

  return (
    <Dialog
      title="Alt Text"
      width={380}
      onCancel={onClose}
      onOk={() => {
        run(setPicture({ alt: text.trim() }));
        onClose();
      }}
    >
      <p className={styles.note}>
        Describe the picture in a sentence or two, for people who can’t see it.
      </p>
      <textarea
        ref={field}
        className={styles.alt}
        rows={4}
        value={text}
        aria-label="Description"
        onChange={(event) => setText(event.target.value)}
      />
    </Dialog>
  );
}
