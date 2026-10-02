/**
 * Sheets: a spreadsheet modelled on Microsoft Excel. Opens the workbook
 * it was launched with, or a blank one.
 */
import { useEffect, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useWindow } from '@/shell/window/WindowContext';
import { basename } from '@/system/fs/paths';

import { loadWorkbook } from '../features/file/load';
import { createSheetsStore, isDirty, SheetsContext, type SheetsStore } from '../shared/store/store';

import { Workspace } from './Workspace';
import styles from './Workspace.module.css';

/** A window with its store: keeps the window's title on the workbook's name. */
export function Sheets({ store }: { store: SheetsStore }) {
  const window = useWindow();

  useEffect(() => {
    const title = () => {
      const state = store.getState();
      window.setTitle(`${state.name}${isDirty(state) ? ' — Edited' : ''}`);
    };
    title();
    return store.subscribe((state, previous) => {
      if (
        state.name !== previous.name ||
        state.version !== previous.version ||
        state.savedVersion !== previous.savedVersion
      )
        title();
    });
  }, [store, window]);

  return (
    <SheetsContext.Provider value={store}>
      <Workspace />
    </SheetsContext.Provider>
  );
}

type Opening = { store: SheetsStore } | { error: string } | null;

export default function SheetsApp({ args }: AppProps) {
  const window = useWindow();
  const path = typeof args?.path === 'string' ? args.path : null;
  const [opening, setOpening] = useState<Opening>(() =>
    path ? null : { store: createSheetsStore() },
  );

  useEffect(() => {
    if (!path) return;
    let live = true;
    loadWorkbook(path).then(
      (workbook) => {
        if (live)
          setOpening({ store: createSheetsStore(workbook, { path, name: basename(path) }) });
      },
      (error: unknown) => {
        if (live) setOpening({ error: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      live = false;
    };
  }, [path]);

  if (opening && 'store' in opening) return <Sheets store={opening.store} />;
  const name = path ? basename(path) : '';
  return (
    <div
      className={styles.workspace}
      onPointerDown={(event) => window.startDrag(event)}
      onDoubleClick={() => window.toggleMaximize()}
    >
      <div className={styles.placeholder} role={opening ? 'alert' : 'status'}>
        {opening ? `“${name}” couldn’t be opened. ${opening.error}` : `Opening “${name}”…`}
      </div>
    </div>
  );
}
