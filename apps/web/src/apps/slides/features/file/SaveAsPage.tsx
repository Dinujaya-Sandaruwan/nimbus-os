import { FolderOpen } from 'lucide-react';
import { useId, useState } from 'react';

import { fs } from '@/system/fs';
import { dirname, displayPath } from '@/system/fs/paths';

import { useSlides } from '../../shared/store/store';

import styles from './Backstage.module.css';
import { useFileContext } from './context';
import { SAVE_KINDS, saveKindOf, type SaveKind } from './formats';
import { documentsFolder } from './load';
import { saveFileAs } from './save';
import { Spinner } from '../../shared/ui/Spinner';
import { usePending } from '../../shared/ui/usePending';

/**
 * File › Save As: the file type to save in, then Browse for where. The
 * type chosen here is kept whatever extension is typed in the dialog.
 */
export function SaveAsPage({ onDone }: { onDone: () => void }) {
  const ctx = useFileContext();
  const name = useSlides((state) => state.name);
  const path = useSlides((state) => state.path);
  const [kind, setKind] = useState<SaveKind>(() => saveKindOf(name) ?? 'pptx');
  const saving = usePending();
  const typeId = useId();
  const folder = path ? dirname(path) : documentsFolder();

  return (
    <>
      <h1 className={styles.heading}>Save As</h1>
      <div className={styles.saveAs}>
        <label className={styles.saveAsLabel} htmlFor={typeId}>
          File type
        </label>
        <select
          id={typeId}
          className={styles.saveAsType}
          value={kind}
          onChange={(event) => setKind(event.target.value as SaveKind)}
        >
          {SAVE_KINDS.map((option) => (
            <option key={option.kind} value={option.kind}>
              {option.label}
            </option>
          ))}
        </select>
        <p className={styles.saveAsFolder}>{displayPath(folder, fs.home())}</p>
        <button
          type="button"
          className={styles.place}
          aria-busy={saving.busy || undefined}
          onClick={() =>
            saving.run(async () => {
              if (await saveFileAs(ctx, kind)) onDone();
            })
          }
        >
          {saving.spinning ? (
            <Spinner size={20} label="Saving" />
          ) : (
            <FolderOpen size={20} aria-hidden="true" />
          )}
          <span>Browse</span>
        </button>
      </div>
    </>
  );
}
