/** File › Print: what to print, a look at each sheet, and the browser's print window. */
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { useState } from 'react';

import { showDialog } from '@/stores/dialogs';
import { useWindow } from '@/shell/window/WindowContext';

import { useSlides } from '../../shared/store/store';
import { Spinner } from '../../shared/ui/Spinner';
import { usePending } from '../../shared/ui/usePending';

import { withSheets } from './offscreen';
import { Options } from './Options';
import styles from './Print.module.css';
import { printPages } from './printPages';
import { SheetView } from './SheetView';
import { DEFAULT_OPTIONS, paperFor, sheetsFor } from './sheets';

const PREVIEW_HEIGHT = 420;

export function PrintPage() {
  const appWindow = useWindow();
  const deck = useSlides((state) => state.deck);
  const currentId = useSlides((state) => state.currentId);
  const name = useSlides((state) => state.name);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [at, setAt] = useState(0);
  const printing = usePending();

  const sheets = sheetsFor(deck, options, currentId);
  const paper = paperFor(deck, options.layout);
  const index = Math.min(at, Math.max(0, sheets.length - 1));
  const sheet = sheets[index];
  const scale = Math.min(PREVIEW_HEIGHT / paper.height, 560 / paper.width);

  return (
    <>
      <h1 className={styles.heading}>Print</h1>
      <div className={styles.split}>
        <div className={styles.settings}>
          <button
            type="button"
            className={styles.bigButton}
            disabled={!sheets.length}
            aria-busy={printing.busy || undefined}
            onClick={() =>
              printing.run(async () => {
                try {
                  await withSheets(deck, sheets, options.layout, paper, (elements) =>
                    printPages(
                      elements,
                      {
                        width: paper.width * 0.75,
                        height: paper.height * 0.75,
                      },
                      name,
                    ),
                  );
                } catch (error) {
                  await showDialog({
                    title: 'The slides couldn’t be printed.',
                    message: error instanceof Error ? error.message : String(error),
                    windowId: appWindow.id,
                    buttons: [{ label: 'OK', value: null, role: 'default' }],
                  });
                }
              })
            }
          >
            {printing.spinning ? (
              <Spinner size={32} label="Preparing" />
            ) : (
              <Printer size={32} aria-hidden="true" />
            )}
            <span>Print</span>
          </button>
          <Options
            value={options}
            onChange={(next) => {
              setOptions(next);
              setAt(0);
            }}
          />
        </div>
        <div className={styles.preview}>
          {sheet ? (
            <>
              <div
                className={styles.previewFrame}
                style={{ width: paper.width * scale, height: paper.height * scale }}
              >
                <div style={{ transform: `scale(${String(scale)})`, transformOrigin: '0 0' }}>
                  <SheetView deck={deck} sheet={sheet} layout={options.layout} paper={paper} />
                </div>
              </div>
              <div className={styles.pager}>
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={index === 0}
                  onClick={() => setAt(index - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span>
                  {index + 1} of {sheets.length}
                </span>
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={index >= sheets.length - 1}
                  onClick={() => setAt(index + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </>
          ) : (
            <p className={styles.note}>There’s nothing to print: every slide is hidden.</p>
          )}
        </div>
      </div>
    </>
  );
}
