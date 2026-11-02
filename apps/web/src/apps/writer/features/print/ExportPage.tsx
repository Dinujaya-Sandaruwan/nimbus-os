import { FileOutput } from 'lucide-react';
import type { Node as PMNode } from 'prosemirror-model';
import { useState, type ReactNode } from 'react';

import { showDialog } from '@/stores/dialogs';
import { openPath } from '@/system/open';

import { BusyIcon } from '../../shared/editor/Spinner';
import { useWriterStore } from '../../shared/editor/store';

import { exportAs, exportPdf } from './print';
import styles from './Print.module.css';

/** A kind of file the document can be written out as, which the app supplies. */
export interface ExportKind {
  id: string;
  label: string;
  icon: ReactNode;
  extension: string;
  points: readonly string[];
  write: (doc: PMNode) => Uint8Array;
}

/** File › Export: a PDF, which looks the same wherever it's opened, or the other kinds of file. */
export function ExportPage({
  windowId,
  kinds = [],
}: {
  windowId: string;
  kinds?: readonly ExportKind[];
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const other = kinds.find((kind) => kind.id === chosen);
  const store = useWriterStore();
  const [openAfter, setOpenAfter] = useState(true);
  const [status, setStatus] = useState<string | null>(null);

  const publish = async () => {
    if (status !== null) return;
    setStatus(other ? 'Saving…' : 'Publishing…');
    try {
      const file = other
        ? await exportAs(store, windowId, other)
        : await exportPdf(store, windowId, (done, count) =>
            setStatus(`Publishing page ${String(Math.min(done + 1, count))} of ${String(count)}…`),
          );
      if (file && openAfter) void openPath(file);
    } catch (error) {
      await showDialog({
        title: other ? 'The file couldn’t be created.' : 'The PDF couldn’t be created.',
        message: error instanceof Error ? error.message : String(error),
        windowId,
        buttons: [{ label: 'OK', value: null, role: 'default' }],
      });
    } finally {
      setStatus(null);
    }
  };

  return (
    <>
      <h1 className={styles.heading}>Export</h1>
      <div className={styles.exportSplit}>
        <div className={styles.kinds}>
          <button
            type="button"
            className={styles.kind}
            aria-current={other ? undefined : 'true'}
            onClick={() => setChosen(null)}
          >
            <FileOutput size={20} aria-hidden="true" />
            <span>Create PDF</span>
          </button>
          {kinds.map((kind) => (
            <button
              key={kind.id}
              type="button"
              className={styles.kind}
              aria-current={other === kind ? 'true' : undefined}
              onClick={() => setChosen(kind.id)}
            >
              {kind.icon}
              <span>{kind.label}</span>
            </button>
          ))}
        </div>
        <div className={styles.exportBody}>
          <h2 className={styles.subheading}>{other ? other.label : 'Create a PDF'}</h2>
          <ul className={styles.points}>
            {other ? (
              other.points.map((point) => <li key={point}>{point}</li>)
            ) : (
              <>
                <li>Keeps the layout, fonts and pictures just as they are on the pages</li>
                <li>Opens the same on any computer, and can’t easily be changed</li>
                <li>
                  The pages are saved as pictures, so their text can’t be selected. For text that
                  can, use Print and choose Save as PDF.
                </li>
              </>
            )}
          </ul>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={openAfter}
              onChange={(event) => setOpenAfter(event.target.checked)}
            />
            {other ? 'Open file after saving' : 'Open file after publishing'}
          </label>
          <button
            type="button"
            className={styles.bigButton}
            disabled={status !== null}
            onClick={() => void publish()}
          >
            <BusyIcon busy={status !== null} size={32}>
              <FileOutput size={32} aria-hidden="true" />
            </BusyIcon>
            <span>{other ? `Create ${other.label}` : 'Create PDF'}</span>
          </button>
          {status && (
            <p className={styles.note} role="status">
              {status}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
