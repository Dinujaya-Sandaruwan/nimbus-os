/**
 * Sheets: a spreadsheet modelled on Microsoft Excel. Opens the workbook
 * it was launched with, or a blank one.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import type { AppProps } from '@/apps/types';
import { useWindow } from '@/shell/window/WindowContext';
import { basename } from '@/system/fs/paths';

import { FileContextValue } from '../features/file/context';
import { describeProblem, loadWorkbook, openedAs } from '../features/file/load';
import { templateBookName } from '../features/file/open';
import { SaveGuard } from '../features/file/SaveGuard';
import { templateById } from '../features/file/templates';
import { pivotDataSource } from '../features/pivot';
import { createSheetsStore, isDirty, SheetsContext, type SheetsStore } from '../shared/store/store';

import { FILE_FORMATS } from './fileFormats';
import { Workspace } from './Workspace';
import styles from './Workspace.module.css';

/**
 * A window with its store: keeps the window's title on the workbook's name.
 * `children` render inside, as the app's close guard.
 */
export function Sheets({ store, children }: { store: SheetsStore; children?: ReactNode }) {
  const window = useWindow();
  const file = useMemo(
    () => ({ store, windowId: window.id, formats: FILE_FORMATS }),
    [store, window.id],
  );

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
      <FileContextValue.Provider value={file}>
        <Workspace />
        {children}
      </FileContextValue.Provider>
    </SheetsContext.Provider>
  );
}

type Opening = { store: SheetsStore } | { title: string; message: string } | null;

/** The engine's hooks into features: GETPIVOTDATA reads the workbook's PivotTables. */
const ENGINE = { pivotData: pivotDataSource };

export default function SheetsApp({ args }: AppProps) {
  const window = useWindow();
  const path = typeof args?.path === 'string' ? args.path : null;
  const [opening, setOpening] = useState<Opening>(() => {
    if (path) return null;
    const template = templateById(args?.template);
    if (!template) return { store: createSheetsStore(undefined, { engine: ENGINE }) };
    const name = templateBookName(template);
    return {
      store: createSheetsStore(template.build(), { name, recalculate: true, engine: ENGINE }),
    };
  });

  useEffect(() => {
    if (!path) return;
    let live = true;
    loadWorkbook(path, FILE_FORMATS).then(
      ({ workbook, recalculate }) => {
        if (live)
          setOpening({
            store: createSheetsStore(workbook, { ...openedAs(path), recalculate, engine: ENGINE }),
          });
      },
      (error: unknown) => {
        if (live) setOpening(describeProblem(error, path));
      },
    );
    return () => {
      live = false;
    };
  }, [path]);

  if (opening && 'store' in opening)
    return (
      <Sheets store={opening.store}>
        <SaveGuard />
      </Sheets>
    );
  const name = path ? basename(path) : '';
  return (
    <div
      className={styles.workspace}
      onPointerDown={(event) => window.startDrag(event)}
      onDoubleClick={() => window.toggleMaximize()}
    >
      <div className={styles.placeholder} role={opening ? 'alert' : 'status'}>
        {opening ? (
          <div>
            <strong>{opening.title}</strong>
            <p>{opening.message}</p>
          </div>
        ) : (
          `Opening “${name}”…`
        )}
      </div>
    </div>
  );
}
