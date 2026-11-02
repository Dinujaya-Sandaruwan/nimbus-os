import { FileText, Globe, Hash } from 'lucide-react';
import type { Node as PMNode } from 'prosemirror-model';
import { useCallback, useMemo, useRef } from 'react';

import { KeyTips } from '@/components/office/KeyTips';
import { useKeyboardOnFront } from '@/shell/window/WindowContext';
import { carriesFiles } from '@/system/fs/dnd';

import { Backstage, FileTab } from '../features/file/Backstage';
import { fileKeyDown, useFileContext } from '../features/file/context';
import { dropDocuments } from '../features/file/open';
import { findInDocument } from '../features/find/commands';
import { useEquationTab } from '../features/equation/useEquationTab';
import { usePictureFormat } from '../features/pictures/usePictureFormat';
import { PageStories } from '../features/headers/PageStories';
import { parseStoryName } from '../features/headers/stories';
import { noteLayout } from '../features/notes/noteDom';
import { PageNotes } from '../features/notes/PageNotes';
import { HELP_PANE } from '../features/help/help';
import { PAGE_SETUP_DIALOG } from '../features/layout/pageSetup';
import { PrintLayout } from '../features/pages/PrintLayout';
import { EXPORTS } from '../features/convert/write';
import { ExportPage, type ExportKind } from '../features/print/ExportPage';
import { PrintPage } from '../features/print/PrintPage';
import { TABS_DIALOG } from '../features/paragraph/tabsModel';
import { WORD_COUNT_DIALOG, wordCount } from '../features/proofing/wordCount';
import { Rulers } from '../features/ruler/Rulers';
import { isSearchKey } from '../features/search/key';
import { SearchBox } from '../features/search/SearchBox';
import { StatusBar } from '../features/status/StatusBar';
import { ZOOM_DIALOG } from '../features/view/ZoomDialog';
import { useTableTabs } from '../features/tables/useTableTabs';
import { useShapeFormat } from '../features/textbox/useShapeFormat';
import { PageWatermark } from '../features/watermark/PageWatermark';
import {
  activeView,
  openDialog,
  showPane,
  useWriter,
  useWriterStore,
} from '../shared/editor/store';

import { BusyBar } from './BusyBar';
import { openDocumentMenu } from './contextMenu';
import { DialogHost } from './DialogHost';
import { PaneHost } from './PaneHost';
import { Ribbon } from './ribbon/Ribbon';
import { ribbonTabs } from './ribbon/tabs';
import { TitleBar } from './TitleBar';
import styles from './Workspace.module.css';

/** File › Info's word count: the whole document, text boxes included, as the status bar counts. */
const EXPORT_ICONS = {
  html: <Globe size={20} aria-hidden="true" />,
  text: <FileText size={20} aria-hidden="true" />,
  markdown: <Hash size={20} aria-hidden="true" />,
};

const EXPORT_KINDS: readonly ExportKind[] = EXPORTS.map((kind) => ({
  ...kind,
  icon: EXPORT_ICONS[kind.id],
}));

const documentWords = (doc: PMNode): number => wordCount(doc, 0, doc.content.size, true).words;

export function Workspace() {
  const headerOpen = useWriter((state) => parseStoryName(state.storyName) !== null);
  const boxOpen = useShapeFormat();
  const equationOpen = useEquationTab();
  const tableOpen = useTableTabs();
  const pictureOpen = usePictureFormat();
  const run = useWriter((state) => state.runBody);
  const ruler = useWriter((state) => state.ruler);
  const file = useFileContext();
  const backstage = useWriter((state) => state.backstage !== null);
  const store = useWriterStore();
  const workspace = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const leave = useCallback(() => activeView(store.getState())?.focus(), [store]);
  useKeyboardOnFront(workspace, () => {
    const state = store.getState();
    if (state.backstage === null && state.dialog === null) activeView(state)?.focus();
  });
  const tabs = useMemo(
    () => ribbonTabs(headerOpen, boxOpen, equationOpen, tableOpen, pictureOpen),
    [headerOpen, boxOpen, equationOpen, tableOpen, pictureOpen],
  );
  return (
    <div
      ref={workspace}
      className={styles.workspace}
      // Ahead of the page, which would take the paths for a picture drop.
      onDropCapture={(event) => {
        if (dropDocuments(file, event.dataTransfer)) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onDragOver={(event) => {
        if (carriesFiles(event.dataTransfer)) event.preventDefault();
      }}
      onKeyDown={(event) => {
        if (isSearchKey(event.nativeEvent)) {
          event.preventDefault();
          search.current?.focus();
        } else fileKeyDown(file, event);
      }}
    >
      <TitleBar>
        <SearchBox
          tabs={tabs}
          ribbon={() => stage.current}
          onFind={(query) => run(findInDocument(query), false)}
          onHelp={(query) => run(showPane(HELP_PANE, query), false)}
          onLeave={leave}
          inputRef={search}
        />
      </TitleBar>
      <div ref={stage} className={styles.stage}>
        <Ribbon tabs={tabs} start={<FileTab />} />
        <div className={styles.main} onContextMenu={(event) => openDocumentMenu(store, event)}>
          <BusyBar />
          <PrintLayout
            notes={noteLayout}
            rulers={
              ruler
                ? (frame) => (
                    <Rulers
                      frame={frame}
                      onTabs={() => run(openDialog(TABS_DIALOG), false)}
                      onPageSetup={() => run(openDialog(PAGE_SETUP_DIALOG), false)}
                    />
                  )
                : undefined
            }
            pageOverlay={(index, count) => (
              <>
                <PageWatermark />
                <PageStories index={index} count={count} />
                <PageNotes index={index} count={count} />
              </>
            )}
          />
          <PaneHost />
        </div>
        <StatusBar
          onWordCount={() => run(openDialog(WORD_COUNT_DIALOG), false)}
          onZoom={() => run(openDialog(ZOOM_DIALOG), false)}
        />
        {backstage && (
          <Backstage
            words={documentWords}
            print={<PrintPage />}
            exportPage={<ExportPage windowId={file.windowId} kinds={EXPORT_KINDS} />}
          />
        )}
      </div>
      <DialogHost />
      <KeyTips root={workspace} />
    </div>
  );
}
