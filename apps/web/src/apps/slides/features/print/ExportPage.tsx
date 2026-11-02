/** File › Export: the deck as a PDF, which looks the same wherever it's opened. */
import { FileOutput } from 'lucide-react';
import { useState } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { showDialog } from '@/stores/dialogs';
import { showSaveDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { basename, dirname } from '@/system/fs/paths';
import { openPath } from '@/system/open';

import { useSlidesApi } from '../../shared/store/store';
import { Spinner } from '../../shared/ui/Spinner';
import { usePending } from '../../shared/ui/usePending';

import { sheetsPdf } from './exportPdf';
import { Options } from './Options';
import styles from './Print.module.css';
import { DEFAULT_OPTIONS, paperFor, sheetsFor } from './sheets';

const stem = (name: string) => name.replace(/\.[^.]+$/, '');

export function ExportPage() {
  const store = useSlidesApi();
  const appWindow = useWindow();
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [openAfter, setOpenAfter] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const exporting = usePending();

  const publish = async () => {
    const { deck, currentId, name, path } = store.getState();
    const sheets = sheetsFor(deck, options, currentId);
    const fileName = `${stem(path ? basename(path) : name)}.pdf`;
    const target = await showSaveDialog({
      windowId: appWindow.id,
      title: 'Export as PDF',
      ...(path ? { directory: dirname(path) } : {}),
      defaultName: fileName,
      acceptLabel: 'Export',
    });
    if (!target) return;
    try {
      setStatus('Publishing…');
      const bytes = await sheetsPdf(
        deck,
        sheets,
        options.layout,
        paperFor(deck, options.layout),
        {
          title: deck.props.title ?? stem(name),
          ...(deck.props.creator ? { author: deck.props.creator } : {}),
          created: new Date(),
        },
        (done) =>
          setStatus(
            `Publishing page ${String(Math.min(done + 1, sheets.length))} of ${String(sheets.length)}…`,
          ),
      );
      await fs.write(target, bytes);
      setStatus(`Saved as ${basename(target)}.`);
      if (openAfter) void openPath(target);
    } catch (error) {
      setStatus(null);
      await showDialog({
        title: 'The PDF couldn’t be created.',
        message: error instanceof Error ? error.message : String(error),
        windowId: appWindow.id,
        buttons: [{ label: 'OK', value: null, role: 'default' }],
      });
    }
  };

  const count = sheetsFor(store.getState().deck, options, store.getState().currentId).length;
  return (
    <>
      <h1 className={styles.heading}>Export</h1>
      <div className={styles.settings}>
        <h2 className={styles.subheading}>Create a PDF</h2>
        <ul className={styles.points}>
          <li>Keeps the layout, fonts and pictures just as they are on the slides</li>
          <li>Opens the same on any computer, and can’t easily be changed</li>
          <li>Its words can be selected and searched</li>
        </ul>
        <Options value={options} onChange={setOptions} />
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={openAfter}
            onChange={(event) => setOpenAfter(event.target.checked)}
          />
          Open the file after publishing
        </label>
        <button
          type="button"
          className={styles.bigButton}
          disabled={!count}
          aria-busy={exporting.busy || undefined}
          onClick={() => exporting.run(publish)}
        >
          {exporting.spinning ? (
            <Spinner size={32} label="Publishing" />
          ) : (
            <FileOutput size={32} aria-hidden="true" />
          )}
          <span>Create PDF</span>
        </button>
        <p className={styles.note} role="status">
          {count ? status : 'There’s nothing to export: every slide is hidden.'}
        </p>
      </div>
    </>
  );
}
