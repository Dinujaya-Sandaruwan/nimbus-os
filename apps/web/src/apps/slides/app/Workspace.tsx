import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { KeyTips } from '@/components/office/KeyTips';
import { openContextMenu } from '@/shell/menu/context-menu';

import { Canvas } from '../features/canvas/Canvas';
import { Backstage, FileTab } from '../features/file/Backstage';
import { fileKeyDown, useFileContext } from '../features/file/context';
import { canDrop, dropFiles } from '../features/file/open';
import { NotesPane } from '../features/notes/NotesPane';
import { SlidePanel } from '../features/panel/SlidePanel';
import { SlideSorter } from '../features/panel/SlideSorter';
import { StatusBar } from '../features/status/StatusBar';
import { newSlide, type Store } from '../shared/store/ops';
import { useSlides, useSlidesApi } from '../shared/store/store';

import { canvasMenu } from './canvasMenu';
import { Ribbon } from './ribbon/Ribbon';
import { TitleBar } from './TitleBar';
import styles from './Workspace.module.css';

/** The keys that work anywhere in the window but a text field. */
function windowKeyDown(store: Store, event: KeyboardEvent): void {
  const state = store.getState();
  const mod = event.ctrlKey || event.metaKey;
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
  const workspace = useRef<HTMLDivElement>(null);

  // Out of the backstage, the keys go to the slide again.
  useEffect(() => {
    if (backstage) return;
    workspace.current
      ?.querySelector<HTMLElement>('[data-canvas], [data-panel]')
      ?.focus({ preventScroll: true });
  }, [backstage, view]);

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
        <Ribbon
          tabs={[{ id: 'home', label: 'Home', content: null }]}
          start={<FileTab />}
          tab={tab}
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
              <SlidePanel />
              <div className={styles.editor}>
                <Canvas
                  onContextMenu={(event) => {
                    event.preventDefault();
                    openContextMenu(event, canvasMenu(store));
                  }}
                />
                {showNotes && view === 'normal' && <NotesPane />}
              </div>
            </>
          )}
        </div>
        <StatusBar />
        {backstage && <Backstage />}
      </div>
      <KeyTips root={workspace} />
    </div>
  );
}
