import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { keyTip } from '@/components/office/ribbonControls';

import { isDirty, useSheets } from '../../shared/store/store';

import styles from './Backstage.module.css';

/** The ribbon's File tab, which opens the backstage. */
export function FileTab() {
  const set = useSheets((state) => state.set);
  return (
    <button
      type="button"
      className={styles.fileTab}
      {...keyTip('F')}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => set({ backstage: 'info' })}
    >
      File
    </button>
  );
}

/** The commands that come with file support, shown as Excel lists them. */
const LATER = ['New', 'Open', 'Save', 'Save As', 'Print', 'Export'];

/**
 * File's backstage, over the ribbon, sheet and status bar. For now it
 * shows the workbook's details; the file commands arrive with file support.
 */
export function Backstage() {
  const name = useSheets((state) => state.name);
  const path = useSheets((state) => state.path);
  const dirty = useSheets(isDirty);
  const set = useSheets((state) => state.set);
  const focus = useSheets((state) => state.focus);
  const back = useRef<HTMLButtonElement>(null);
  const close = () => {
    set({ backstage: null });
    focus();
  };

  useEffect(() => back.current?.focus(), []);

  return (
    <div
      className={styles.backstage}
      role="dialog"
      aria-label="File"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        close();
      }}
    >
      <nav className={styles.rail}>
        <button ref={back} type="button" className={styles.back} aria-label="Back" onClick={close}>
          <ArrowLeft size={18} />
        </button>
        <button type="button" className={styles.item} aria-current="page">
          Info
        </button>
        {LATER.map((label) => (
          <button
            key={label}
            type="button"
            className={styles.item}
            disabled
            title="Arrives with file support"
          >
            {label}
          </button>
        ))}
      </nav>
      <section className={styles.page}>
        <h1>Info</h1>
        <dl>
          <dt>Name</dt>
          <dd>{name}</dd>
          <dt>Location</dt>
          <dd>{path ?? 'Not saved yet'}</dd>
          <dt>Changes</dt>
          <dd>{dirty ? 'Edited since it was saved' : 'None since it was saved'}</dd>
        </dl>
      </section>
    </div>
  );
}
