import { lazy, Suspense } from 'react';

import { ProgressBar, Skeleton } from '../../shared/ui';

import styles from './LazyNoteEditor.module.css';
import type { NoteEditorProps } from './NoteEditor';
import { preloadNoteEditor } from './preload';

const Editor = lazy(() => preloadNoteEditor().then(({ NoteEditor }) => ({ default: NoteEditor })));

/**
 * Reading notes shouldn't pay for an editor, so its code comes when first asked
 * for. The stand-in sits in the same column as the text so nothing jumps.
 */
export function LazyNoteEditor(props: NoteEditorProps) {
  return (
    <Suspense
      fallback={
        <div className={styles.loading} role="status" aria-label="Opening the editor">
          <ProgressBar />
          <div className={styles.column}>
            <Skeleton />
          </div>
        </div>
      }
    >
      <Editor {...props} />
    </Suspense>
  );
}
