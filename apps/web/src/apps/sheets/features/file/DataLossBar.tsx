import { X } from 'lucide-react';
import { useStore } from 'zustand';

import { useFileContext } from './context';
import { fileNotices } from './notices';
import { useSheetsOptions } from '../../shared/store/options';
import { Spinner } from './Spinner';
import { usePending } from './usePending';
import { saveFileAs } from './save';
import styles from './DataLossBar.module.css';

const FORMAT_NAMES = { csv: 'comma-delimited (.csv)', tsv: 'tab-delimited (.tsv)' } as const;

/**
 * Excel's yellow bar after saving as CSV: only the active sheet's values
 * were kept, and Save As puts the workbook in an Excel format.
 */
export function DataLossBar() {
  const ctx = useFileContext();
  const notices = fileNotices(ctx.store);
  const kind = useStore(notices, (state) => state.dataLoss);
  const saving = usePending();
  if (!kind || kind === 'xlsx') return null;
  const dismiss = () => notices.getState().dismiss();
  return (
    <div className={styles.bar} role="status" aria-label="Possible data loss">
      <strong>POSSIBLE DATA LOSS</strong>
      <span className={styles.text}>
        Some features might be lost if you save this workbook in the {FORMAT_NAMES[kind]} format. To
        preserve these features, save it in an Excel file format.
      </span>
      <button
        type="button"
        className={styles.button}
        onClick={() => {
          useSheetsOptions.getState().change({ csvWarning: false });
          dismiss();
        }}
      >
        Don’t show again
      </button>
      <button
        type="button"
        className={styles.button}
        disabled={saving.busy}
        aria-busy={saving.busy}
        onClick={() =>
          saving.run(async () => {
            if (await saveFileAs(ctx, 'xlsx')) dismiss();
          })
        }
      >
        {saving.spinning && <Spinner size={12} />}
        Save As…
      </button>
      <button type="button" className={styles.close} aria-label="Close" onClick={dismiss}>
        <X size={14} />
      </button>
    </div>
  );
}
