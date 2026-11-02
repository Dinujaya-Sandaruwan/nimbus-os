import { Dialog, DialogButton } from '@/components/office/Dialog';

import { checkEdit, updateEdit } from '../../shared/store/editing';
import { useSheetsStore } from '../../shared/store/store';

import styles from './Editing.module.css';

/**
 * Excel's "There's a problem with this formula." On OK the editor gets
 * the keyboard back with the part it couldn't read selected.
 */
export function FormulaProblem({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const close = () => {
    const edit = store.getState().edit;
    const checked = edit && checkEdit(edit.text);
    if (checked && !checked.ok) {
      const start = Math.min(checked.error.start, edit.text.length);
      const end = Math.max(start, Math.min(checked.error.end, edit.text.length));
      updateEdit(store, { selStart: start, selEnd: end });
    }
    onClose();
  };
  return (
    <Dialog
      title="Sheets"
      onOk={close}
      onCancel={close}
      width={460}
      buttons={
        <DialogButton primary onClick={close}>
          OK
        </DialogButton>
      }
    >
      <div className={styles.problem}>
        <p>
          <strong>There&rsquo;s a problem with this formula.</strong>
        </p>
        <p>Not trying to type a formula?</p>
        <p>
          When the first character is an equal (&ldquo;=&rdquo;) or minus (&ldquo;-&rdquo;) sign,
          Sheets thinks it&rsquo;s a formula:
        </p>
        <ul>
          <li>you type: =1+1, cell shows: 2</li>
        </ul>
        <p>To get around this, type an apostrophe (&rsquo;) first:</p>
        <ul>
          <li>you type: &rsquo;=1+1, cell shows: =1+1</li>
        </ul>
      </div>
    </Dialog>
  );
}
