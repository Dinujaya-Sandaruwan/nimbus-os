import { ChevronLeft, ChevronRight, Printer } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';

import { BusyIcon } from '../../shared/editor/Spinner';
import { useWriter, useWriterStore } from '../../shared/editor/store';

import { pageCopy } from './pageCopy';
import { parsePageRange } from './pageRange';
import { printDocument } from './print';
import styles from './Print.module.css';

/**
 * File › Print: which pages to print, and a preview of each as it will
 * print. The browser's print window then picks the printer and the
 * copies, or Save as PDF.
 */

type Which = 'all' | 'current' | 'custom';

/** The pages chosen, from 0, or null when a custom range names none. */
function chosen(which: Which, custom: string, count: number, current: number): number[] | null {
  if (which === 'current') return [Math.min(current, count) - 1];
  if (which === 'custom') return parsePageRange(custom, count);
  return Array.from({ length: count }, (_, index) => index);
}

/** A page as it prints, fitted into the room there is for it. */
function PagePreview({ index }: { index: number }) {
  const store = useWriterStore();
  const view = useWriter((state) => state.view);
  const room = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);

  useLayoutEffect(() => {
    const host = paper.current;
    const area = room.current;
    if (!view || !host || !area) return;
    const copy = pageCopy(view, index);
    host.replaceChildren(...(copy ? [copy] : []));
    if (!copy) return;
    const width = parseFloat(copy.style.width);
    const height = parseFloat(copy.style.height);
    const measure = () =>
      setFit(Math.min((area.clientWidth - 48) / width, (area.clientHeight - 48) / height, 1.5));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, [store, view, index]);

  return (
    <div ref={room} className={styles.previewRoom}>
      <div ref={paper} className={styles.paper} style={{ zoom: Math.max(0.1, fit) }} />
    </div>
  );
}

export function PrintPage() {
  const store = useWriterStore();
  const count = useWriter((state) => state.pageCount);
  const current = useWriter((state) => state.currentPage);
  const [which, setWhich] = useState<Which>('all');
  const [custom, setCustom] = useState('');
  const [shown, setShown] = useState<number | null>(null);
  const [printing, setPrinting] = useState(false);
  const pages = chosen(which, custom, count, current);
  const list = pages ?? [];
  // The page with the cursor on it, until another is turned to.
  const position = Math.min(shown ?? Math.max(0, list.indexOf(current - 1)), list.length - 1);
  const index = list[position];

  return (
    <>
      <h1 className={styles.heading}>Print</h1>
      <div className={styles.printSplit}>
        <div className={styles.settings}>
          <button
            type="button"
            className={styles.bigButton}
            disabled={!pages || printing}
            onClick={() => {
              if (!pages) return;
              setPrinting(true);
              void printDocument(store, pages).finally(() => setPrinting(false));
            }}
          >
            <BusyIcon busy={printing} size={32}>
              <Printer size={32} aria-hidden="true" />
            </BusyIcon>
            <span>Print</span>
          </button>
          <h2 className={styles.subheading}>Settings</h2>
          <label className={styles.field}>
            <span>Pages to print</span>
            <select
              value={which}
              onChange={(event) => {
                setWhich(event.target.value as Which);
                setShown(null);
              }}
            >
              <option value="all">Print All Pages</option>
              <option value="current">Print Current Page</option>
              <option value="custom">Custom Print</option>
            </select>
          </label>
          <label className={styles.field}>
            <span>Pages</span>
            <input
              value={custom}
              placeholder="e.g. 1-3, 5"
              aria-invalid={which === 'custom' && !pages}
              onChange={(event) => {
                setCustom(event.target.value);
                setWhich(event.target.value.trim() ? 'custom' : 'all');
                setShown(null);
              }}
            />
          </label>
          {which === 'custom' && !pages && (
            <p className={styles.error} role="alert">
              Type page numbers and ranges from 1 to {count}, such as 1-3, 5.
            </p>
          )}
          <p className={styles.note}>
            The print window that opens next chooses the printer and the number of copies. Choose
            Save as PDF there for a PDF whose text can be selected.
          </p>
        </div>
        <div className={styles.preview}>
          {index === undefined ? (
            <p className={styles.note}>No pages to print.</p>
          ) : (
            <PagePreview index={index} />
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
              {list.length ? position + 1 : 0} of {list.length}
            </span>
            <button
              type="button"
              aria-label="Next Page"
              title="Next Page"
              disabled={position >= list.length - 1}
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
