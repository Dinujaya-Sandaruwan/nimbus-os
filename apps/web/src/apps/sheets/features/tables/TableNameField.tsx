import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';

import styles from './TableDesignTab.module.css';

/**
 * Table Design's Table Name box. A new name takes effect on Enter or on
 * leaving the box; `onRename` answers a refused one with why (as
 * `tableNameError`), shown in a message before the old name comes back.
 */
export function TableNameField({
  name,
  onRename,
}: {
  name: string;
  onRename: (name: string) => string | undefined;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();

  const dismiss = () => setError(undefined);

  const commit = () => {
    if (draft === null) return;
    const next = draft.trim();
    setDraft(null);
    if (next === name) return;
    const problem = onRename(next);
    if (problem) setError(problem);
  };

  return (
    <div className={styles.name}>
      <label htmlFor={id}>Table Name:</label>
      <input
        id={id}
        className={styles.nameInput}
        value={draft ?? name}
        spellCheck={false}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
          else if (event.key === 'Escape') setDraft(null);
        }}
      />
      {error && (
        <Dialog
          title="Sheets"
          width={340}
          onOk={dismiss}
          onCancel={dismiss}
          buttons={
            <DialogButton primary onClick={dismiss}>
              OK
            </DialogButton>
          }
        >
          <div role="alert">{error}</div>
        </Dialog>
      )}
    </div>
  );
}
