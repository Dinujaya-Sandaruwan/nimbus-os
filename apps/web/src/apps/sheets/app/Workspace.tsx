import { useRef, useState, type KeyboardEvent } from 'react';

import { KeyTips } from '@/components/office/KeyTips';
import { useKeyboardOnFront } from '@/shell/window/WindowContext';

import { Backstage, FileTab } from '../features/file/Backstage';
import { fileKeyDown, useFileContext } from '../features/file/context';
import { DataLossBar } from '../features/file/DataLossBar';
import { canDrop, dropFiles } from '../features/file/open';
import { ExportPage, PrintPage } from '../features/print';
import { usePrintRegion } from './printRegion';
import { FormulaBar } from '../features/formulaBar/FormulaBar';
import { HorizontalScrollbar } from '../features/grid/Scrollbar';
import { InfoProtect } from '../features/protection';
import { SheetTabs } from '../features/sheetTabs/SheetTabs';
import { Splitter, TAB_SHARE } from '../features/sheetTabs/Splitter';
import { StatusBar } from '../features/status/StatusBar';
import { showNextSheet } from '../shared/store/sheetOps';
import { useSheets, useSheetsStore, type SheetsStore } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { PaneHost } from './PaneHost';
import { SheetGrid } from './SheetGrid';
import { Ribbon } from './ribbon/Ribbon';
import { useRibbonTabs } from './ribbon/useRibbonTabs';
import { TitleBar } from './TitleBar';
import styles from './Workspace.module.css';

/**
 * Ctrl+Z and Ctrl+Y anywhere in the window but a text field, which keeps
 * its own undo, and Ctrl+Page Up and Down to the sheet before or after.
 */
function windowKeyDown(store: SheetsStore, event: KeyboardEvent) {
  const mod = event.ctrlKey || event.metaKey;
  if (!mod || event.altKey) return;
  const target = event.target as HTMLElement;
  if (target.closest('input, textarea, [contenteditable="true"]')) return;
  const key = event.key.toLowerCase();
  const state = store.getState();
  if (key === 'pageup' || key === 'pagedown') showNextSheet(store, key === 'pageup' ? -1 : 1);
  else if (key === 'z' && !event.shiftKey) state.undo();
  else if (key === 'y' || (key === 'z' && event.shiftKey)) state.redo();
  else return;
  event.preventDefault();
}

/** A Sheets window: title bar, ribbon, the sheet with its panes, and the status bar, with Alt's key tips. */
export function Workspace() {
  const store = useSheetsStore();
  const file = useFileContext();
  const printRegion = usePrintRegion();
  const backstage = useSheets((state) => state.backstage !== null);
  const formulaBar = useSheets((state) => state.showFormulaBar);
  const tabs = useRibbonTabs();
  const [tabShare, setTabShare] = useState(TAB_SHARE);
  const workspace = useRef<HTMLDivElement>(null);
  useKeyboardOnFront(workspace, () => {
    const state = store.getState();
    if (state.backstage === null && state.dialog === null) state.focus();
  });
  return (
    <div
      ref={workspace}
      className={styles.workspace}
      onKeyDown={(event) => {
        if (!fileKeyDown(file, event)) windowKeyDown(store, event);
      }}
      onDragOver={(event) => {
        if (canDrop(event.dataTransfer)) event.preventDefault();
      }}
      onDrop={(event) => {
        if (dropFiles(file, event.dataTransfer)) event.preventDefault();
      }}
    >
      <TitleBar />
      <div className={styles.stage}>
        <Ribbon tabs={tabs} start={<FileTab />} />
        <DataLossBar />
        {formulaBar && <FormulaBar />}
        <div className={styles.main}>
          <div className={styles.sheet}>
            <SheetGrid />
            <div className={styles.bottom}>
              <div className={styles.tabs} style={{ flexBasis: `${String(tabShare * 100)}%` }}>
                <SheetTabs />
              </div>
              <Splitter share={tabShare} onChange={setTabShare} />
              <div className={styles.hscroll}>
                <HorizontalScrollbar />
              </div>
            </div>
          </div>
          <PaneHost />
        </div>
        <StatusBar />
        {backstage && (
          <Backstage
            protect={<InfoProtect />}
            print={<PrintPage region={printRegion} windowId={file.windowId} />}
            exportPage={<ExportPage region={printRegion} windowId={file.windowId} />}
          />
        )}
      </div>
      <DialogHost />
      <KeyTips root={workspace} />
    </div>
  );
}
