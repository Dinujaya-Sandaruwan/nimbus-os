import { FileOutput } from 'lucide-react';
import { useState } from 'react';

import { showDialog } from '@/stores/dialogs';
import { openPath } from '@/system/open';

import { BusyIcon } from '../../shared/editor/Spinner';
import { useWriterStore } from '../../shared/editor/store';

import { exportPdf } from './print';
import styles from './Print.module.css';

/** File › Export: the document published as a PDF, which looks the same wherever it's opened. */
export function ExportPage({ windowId }: { windowId: string }) {
  const store = useWriterStore();
  const [openAfter, setOpenAfter] = useState(true);
  const [status, setStatus] = useState<string | null>(null);

  const publish = async () => {
    setStatus('Publishing…');
    try {
      const file = await exportPdf(store, windowId, (done, count) =>
        setStatus(`Publishing page ${String(Math.min(done + 1, count))} of ${String(count)}…`),
      );
      if (file && openAfter) void openPath(file);
    } catch (error) {
      await showDialog({
        title: 'The PDF couldn’t be created.',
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
          <button type="button" className={styles.kind} aria-current="true">
            <FileOutput size={20} aria-hidden="true" />
            <span>Create PDF</span>
          </button>
        </div>
        <div className={styles.exportBody}>
          <h2 className={styles.subheading}>Create a PDF</h2>
          <ul className={styles.points}>
            <li>Keeps the layout, fonts and pictures just as they are on the pages</li>
            <li>Opens the same on any computer, and can’t easily be changed</li>
            <li>
              The pages are saved as pictures, so their text can’t be selected. For text that can,
              use Print and choose Save as PDF.
            </li>
          </ul>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={openAfter}
              onChange={(event) => setOpenAfter(event.target.checked)}
            />
            Open file after publishing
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
            <span>Create PDF</span>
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
