import { useEffect, useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import styles from '@/components/office/Dialog.module.css';
import { Field } from '@/components/office/DialogFields';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { displayName } from '../../shared/model/resolve';

import { nameProblem, renameStyle } from './edit';

/** The Rename Style dialog's name in the store; its target is the style's id. */
export const RENAME_STYLE_DIALOG = 'rename-style';

/** The gallery's Rename…: a new name for the style, checked against the others. */
export function RenameStyleDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const editor = useWriter(activeEditor);
  const target = useWriter((state) => state.dialogTarget);
  const run = useWriter((state) => state.run);
  const { styles: all } = docAttrs(editor.doc);
  const style = target ? all.byId[target] : undefined;
  const [name, setName] = useState(() => (style ? displayName(style) : ''));
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!style) onClose();
  }, [style, onClose]);

  if (!style) return null;

  const ok = () => {
    const found = nameProblem(all, style.id, name);
    if (found) setProblem(found);
    else {
      onClose();
      run(renameStyle(style.id, name));
    }
  };

  return (
    <Dialog title="Rename Style" width={320} onOk={ok} onCancel={onClose}>
      <Field label="Rename style to:" htmlFor={id}>
        <input
          id={id}
          className={styles.input}
          value={name}
          data-autofocus
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setName(event.target.value);
            setProblem(null);
          }}
        />
      </Field>
      {problem && (
        <div className={styles.note} role="alert">
          {problem}
        </div>
      )}
    </Dialog>
  );
}
