import { ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import { showDialog } from '@/stores/dialogs';

import {
  DEFAULT_PAGE_SETUP,
  MARGIN_PRESETS,
  PAPER_SIZES,
  pageSetupOf,
} from '../../shared/model/pageSetup';
import { PX_PER_INCH } from '../../shared/layout/pages';
import { changePageSetup, PAGE_SETUP } from '../../shared/store/pageSetup';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';
import { usePending } from '../../shared/ui/usePending';

import { drawing, printWorkbook } from './commands';
import { printJob, type JobPage, type PrintWhat } from './job';
import type { PrintRegion } from './PrintedPage';
import styles from './Print.module.css';

/** A page as it prints, fitted into the room there is for it. */
function PagePreview({
  item,
  total,
  region,
}: {
  item: JobPage;
  total: number;
  region: PrintRegion;
}) {
  const store = useSheetsStore();
  const room = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0.5);
  const width = item.from.pages.paper.width * PX_PER_INCH;
  const height = item.from.pages.paper.height * PX_PER_INCH;

  useLayoutEffect(() => {
    const area = room.current;
    if (!area) return;
    const measure = () =>
      setFit(
        Math.max(0.1, Math.min((area.clientWidth - 40) / width, (area.clientHeight - 40) / height, 1.5)),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [width, height]);

  const [page] = drawing(store, [item], region, total);
  return (
    <div ref={room} className={styles.previewRoom}>
      <div className={styles.paper} style={{ zoom: fit }}>
        {page?.element}
      </div>
    </div>
  );
}

const SCALINGS = [
  ['none', 'No Scaling'],
  ['sheet', 'Fit Sheet on One Page'],
  ['cols', 'Fit All Columns on One Page'],
  ['rows', 'Fit All Rows on One Page'],
] as const;

/**
 * File > Print: what to print, how, and a preview of each page as it will
 * print. The browser's print window then picks the printer and the copies.
 */
export function PrintPage({
  region,
  windowId,
}: {
  region: PrintRegion;
  windowId: string;
}) {
  const store = useSheetsStore();
  const revision = useSheets((state) => state.revision);
  const sheet = useSheets(activeSheetOf);
  const [what, setWhat] = useState<PrintWhat>('active');
  const [shown, setShown] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const setup = pageSetupOf(sheet);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const job = useMemo(() => printJob(store, what), [store, what, revision, sheet]);
  const position = Math.min(shown, Math.max(0, job.length - 1));
  const item = job[position];

  const printing = usePending(async () => {
    setStatus('Getting pages ready...');
    try {
      await printWorkbook(store, what, region, (done, count) =>
        setStatus(`Getting page ${String(Math.min(done + 1, count))} of ${String(count)} ready...`),
      );
    } catch (error) {
      await showDialog({
        title: 'The sheet couldn’t be printed.',
        message: error instanceof Error ? error.message : String(error),
        windowId,
        buttons: [{ label: 'OK', value: null, role: 'default' }],
      });
    } finally {
      setStatus(null);
    }
  });

  const marginName =
    MARGIN_PRESETS.find(
      (preset) => JSON.stringify(preset.margins) === JSON.stringify(setup.margins),
    )?.name ?? 'Custom';
  const scaling = !setup.fitTo
    ? setup.scale === 100
      ? 'none'
      : 'custom'
    : setup.fitTo.wide === 1 && setup.fitTo.tall === 1
      ? 'sheet'
      : setup.fitTo.wide === 1 && setup.fitTo.tall === 0
        ? 'cols'
        : setup.fitTo.wide === 0 && setup.fitTo.tall === 1
          ? 'rows'
          : 'custom';
  const setScaling = (value: string) => {
    const fitTo =
      value === 'sheet'
        ? { wide: 1, tall: 1 }
        : value === 'cols'
          ? { wide: 1, tall: 0 }
          : value === 'rows'
            ? { wide: 0, tall: 1 }
            : null;
    changePageSetup(store, 'Scaling', {
      fitTo,
      ...(value === 'none' && { scale: DEFAULT_PAGE_SETUP.scale }),
    });
    setShown(0);
  };

  return (
    <>
      <h1 className={styles.title}>Print</h1>
      <div className={styles.printSplit}>
        <div className={styles.settings}>
          <button
            type="button"
            className={styles.bigButton}
            disabled={job.length === 0}
            aria-busy={printing.pending || undefined}
            onClick={printing.run}
          >
            {printing.spinning ? (
              <span className={styles.spinner} role="img" aria-label="Printing" />
            ) : (
              <Printer size={32} aria-hidden="true" />
            )}
            <span>Print</span>
          </button>
          <p className={styles.status} role="status">
            {status}
          </p>
          <h2 className={styles.subheading}>Settings</h2>
          <label className={styles.field}>
            <span>What to print</span>
            <select
              value={what}
              onChange={(event) => {
                setWhat(event.target.value as PrintWhat);
                setShown(0);
              }}
            >
              <option value="active">Print Active Sheet</option>
              <option value="workbook">Print Entire Workbook</option>
              <option value="selection">Print Selection</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>Orientation</span>
            <select
              value={setup.orientation}
              onChange={(event) => {
                changePageSetup(store, 'Orientation', {
                  orientation: event.target.value as typeof setup.orientation,
                });
                setShown(0);
              }}
            >
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>Paper</span>
            <select
              value={setup.paper}
              onChange={(event) => {
                changePageSetup(store, 'Paper Size', { paper: event.target.value as typeof setup.paper });
                setShown(0);
              }}
            >
              {PAPER_SIZES.map((paper) => (
                <option key={paper.id} value={paper.id}>
                  {paper.name}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>Margins</span>
            <select
              value={marginName}
              onChange={(event) => {
                const preset = MARGIN_PRESETS.find((each) => each.name === event.target.value);
                if (preset) changePageSetup(store, 'Margins', { margins: preset.margins });
                setShown(0);
              }}
            >
              {MARGIN_PRESETS.map((preset) => (
                <option key={preset.name} value={preset.name}>
                  {preset.name}
                </option>
              ))}
              {marginName === 'Custom' && <option value="Custom">Custom</option>}
            </select>
          </label>
          <label className={styles.field}>
            <span>Scaling</span>
            <select value={scaling} onChange={(event) => setScaling(event.target.value)}>
              {SCALINGS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
              {scaling === 'custom' && <option value="custom">Custom Scaling</option>}
            </select>
          </label>
          <button
            type="button"
            className={styles.link}
            onClick={() => store.getState().openDialog(PAGE_SETUP, 'page')}
          >
            Page Setup...
          </button>
          <p className={styles.note}>
            The print window that opens next chooses the printer and the number of copies.
          </p>
        </div>
        <div className={styles.preview}>
          {item ? (
            <PagePreview item={item} total={job.length} region={region} />
          ) : (
            <div className={styles.previewRoom}>
              <p className={styles.note}>
                {what === 'workbook' ? 'This workbook is' : 'This sheet is'} empty, so there’s
                nothing to print.
              </p>
            </div>
          )}
          <div className={styles.pager}>
            <button
              type="button"
              aria-label="Previous Page"
              title="Previous Page"
              disabled={position <= 0}
              onClick={() => setShown(position - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {job.length ? position + 1 : 0} of {job.length}
            </span>
            <button
              type="button"
              aria-label="Next Page"
              title="Next Page"
              disabled={position >= job.length - 1}
              onClick={() => setShown(position + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
