import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { KeyTips } from '@/components/office/KeyTips';
import { PopoverClass } from '@/components/office/popoverClass';
import { openContextMenu } from '@/shell/menu/context-menu';
import { useKeyboardOnFront } from '@/shell/window/WindowContext';
import { draggedPaths } from '@/system/fs/dnd';

import { onCopy, onCut, onPaste } from '../features/arrange/clipboard';
import { Canvas } from '../features/canvas/Canvas';
import { Backstage, FileTab } from '../features/file/Backstage';
import { fileKeyDown, useFileContext } from '../features/file/context';
import { canDrop, dropFiles } from '../features/file/open';
import { MasterPanel } from '../features/master/MasterPanel';
import { NotesPane } from '../features/notes/NotesPane';
import { SlidePanel } from '../features/panel/SlidePanel';
import { ExportPage } from '../features/print/ExportPage';
import { PrintPage } from '../features/print/PrintPage';
import { SlideShow } from '../features/show/SlideShow';
import { SlideSorter } from '../features/panel/SlideSorter';
import { StatusBar } from '../features/status/StatusBar';
import { textKeyDown } from '../features/text/keys';
import { currentFormat, newSlide, type Store } from '../shared/store/ops';
import { insertPictureFile, insertPicturePath, isPictureName } from '../shared/store/pictures';
import { useSlides, useSlidesApi } from '../shared/store/store';

import { canvasMenu } from './canvasMenu';
import { DialogHost } from './DialogHost';
import { PaneHost } from './PaneHost';
import { Ribbon } from './ribbon/Ribbon';
import { useRibbonTabs } from './ribbon/useRibbonTabs';
import { TitleBar } from './TitleBar';
import styles from './Workspace.module.css';

/** Pictures dropped on the window go on the slide. Returns whether the drop held any. */
function dropPictures(store: Store, data: DataTransfer): boolean {
  const paths = draggedPaths(data)?.filter(isPictureName);
  if (paths?.length) {
    void (async () => {
      for (const path of paths) await insertPicturePath(store, path);
    })();
    return true;
  }
  const files = [...data.files].filter((file) => file.type.startsWith('image/'));
  if (!files.length) return false;
  void (async () => {
    for (const file of files) await insertPictureFile(store, file);
  })();
  return true;
}

/** The keys that work anywhere in the window but a text field. */
function windowKeyDown(store: Store, event: KeyboardEvent): void {
  const state = store.getState();
  const mod = event.ctrlKey || event.metaKey;
  // These work while typing on a slide too, though not in the window's fields.
  const lower = event.key.toLowerCase();
  const inField = (event.target as HTMLElement).closest('input, textarea, select');
  if (mod && !event.altKey && !inField && ['k', 'f', 'h', 'p'].includes(lower)) {
    if (lower === 'p') state.set({ backstage: 'print' });
    else if (lower !== 'k') state.set({ dialog: 'find' });
    else if (currentFormat(state)) state.set({ dialog: 'link' });
    event.preventDefault();
    return;
  }
  if (event.key === 'F5' && !mod && !event.altKey) {
    const at = state.deck.slides.findIndex((slide) => slide.id === state.currentId);
    state.set({ show: { from: event.shiftKey ? Math.max(0, at) : 0, presenter: false } });
    event.preventDefault();
    return;
  }
  if (!mod || event.altKey) return;
  const target = event.target as HTMLElement;
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
  const key = event.key.toLowerCase();
  if (key === 'z' && !event.shiftKey) state.undo();
  else if (key === 'y' || (key === 'z' && event.shiftKey)) state.redo();
  else if (key === 'm' && state.view !== 'master') newSlide(store);
  else return;
  event.preventDefault();
}

/** A Slides window: title bar, ribbon, thumbnails, the slide and its notes, the status bar. */
export function Workspace() {
  const store = useSlidesApi();
  const file = useFileContext();
  const backstage = useSlides((state) => state.backstage !== null);
  const view = useSlides((state) => state.view);
  const showNotes = useSlides((state) => state.showNotes);
  const notice = useSlides((state) => state.notice);
  const [tab, setTab] = useState('home');
  // Going into Slide Master view opens its tab, and leaving it goes back to View.
  const [lastView, setLastView] = useState(view);
  if (view !== lastView) {
    setLastView(view);
    if (view === 'master') setTab('master');
    else if (tab === 'master') setTab('view');
  }
  const workspace = useRef<HTMLDivElement>(null);
  const tabs = useRibbonTabs();

  const focusSlide = () =>
    workspace.current
      ?.querySelector<HTMLElement>('[data-canvas], [data-panel]')
      ?.focus({ preventScroll: true });

  // Out of the backstage, the keys go to the slide again.
  useEffect(() => {
    if (!backstage) focusSlide();
  }, [backstage, view]);

  useKeyboardOnFront(workspace, () => {
    const state = store.getState();
    if (state.backstage === null && state.dialog === null && state.show === null) focusSlide();
  });

  return (
    <PopoverClass.Provider value={styles.tokens}>
      <div
        ref={workspace}
        className={styles.workspace}
        onKeyDown={(event) => {
          if (fileKeyDown(file, event)) return;
          if (textKeyDown(store, event)) event.preventDefault();
          else windowKeyDown(store, event);
        }}
        onDragOver={(event) => {
          if (canDrop(event.dataTransfer)) event.preventDefault();
        }}
        onDrop={(event) => {
          if (dropPictures(store, event.dataTransfer) || dropFiles(file, event.dataTransfer))
            event.preventDefault();
        }}
        onCopy={(event) => onCopy(store, event)}
        onCut={(event) => onCut(store, event)}
        onPaste={(event) => {
          onPaste(store, event, (picture) => {
            void insertPictureFile(store, picture);
          });
        }}
      >
        <TitleBar />
        <div className={styles.stage}>
          <Ribbon
            tabs={tabs}
            start={<FileTab />}
            tab={tabs.some((each) => each.id === tab) ? tab : 'home'}
            onTab={setTab}
          />
          {notice && (
            <div className={styles.notice} role="status">
              <span>{notice}</span>
              <button type="button" onClick={() => store.getState().set({ notice: null })}>
                Dismiss
              </button>
            </div>
          )}
          <div className={styles.main}>
            {view === 'sorter' ? (
              <SlideSorter />
            ) : (
              <>
                {view === 'master' ? <MasterPanel /> : <SlidePanel />}
                <div className={styles.editor}>
                  <SlideShow place="preview" />
                  <Canvas
                    badges={tab === 'animations'}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      openContextMenu(event, canvasMenu(store));
                    }}
                  />
                  {showNotes && view === 'normal' && <NotesPane />}
                </div>
              </>
            )}
            <PaneHost />
          </div>
          <StatusBar />
          <DialogHost />
          {backstage && <Backstage print={<PrintPage />} exportPage={<ExportPage />} />}
        </div>
        <SlideShow place="full" />
        <KeyTips root={workspace} />
      </div>
    </PopoverClass.Provider>
  );
}
