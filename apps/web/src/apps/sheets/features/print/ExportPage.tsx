import { FileOutput } from 'lucide-react';
import { useState } from 'react';

import { showDialog } from '@/stores/dialogs';
import { openPath } from '@/system/open';

import { useSheetsStore } from '../../shared/store/store';
import { usePending } from '../../shared/ui/usePending';

import { exportPdf } from './commands';
import type { PrintWhat } from './job';
import type { PrintRegion } from './PrintedPage';
import styles from './Print.module.css';

/** File > Export: the workbook published as a PDF, which looks the same wherever it's opened. */
export function ExportPage({ region, windowId }: { region: PrintRegion; windowId: string }) {
  const store = useSheetsStore();
  const [what, setWhat] = useState<PrintWhat>('active');
  const [openAfter, setOpenAfter] = useState(true);
  const [status, setStatus] = useState<string | null>(null);

  const publishing = usePending(async () => {
    setStatus('Publishing...');
    try {
      const file = await exportPdf(store, windowId, what, region, (done, count) =>
        setStatus(`Publishing page ${String(Math.min(done + 1, count))} of ${String(count)}...`),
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
  });

  return (
    <>
      <h1 className={styles.title}>Export</h1>
      <div className={styles.exportBody}>
        <h2 className={styles.subheading}>Create a PDF</h2>
        <ul className={styles.points}>
          <li>Keeps the layout, formats, charts and page setup just as they print</li>
          <li>Looks the same on any computer, and can’t easily be changed</li>
        </ul>
        <label className={styles.field}>
          <span>What to publish</span>
          <select value={what} onChange={(event) => setWhat(event.target.value as PrintWhat)}>
            <option value="active">Active Sheet</option>
            <option value="workbook">Entire Workbook</option>
            <option value="selection">Selection</option>
          </select>
        </label>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={openAfter}
            onChange={(event) => setOpenAfter(event.target.checked)}
          />
          <span>Open the file after publishing</span>
        </label>
        <button
          type="button"
          className={styles.bigButton}
          aria-busy={publishing.pending || undefined}
          onClick={publishing.run}
        >
          {publishing.spinning ? (
            <span className={styles.spinner} role="img" aria-label="Publishing" />
          ) : (
            <FileOutput size={32} aria-hidden="true" />
          )}
          <span>Create PDF</span>
        </button>
        <p className={styles.status} role="status">
          {status}
        </p>
      </div>
    </>
  );
}
