/**
 * Writer: a word processor modelled on Microsoft Word. Opens the file it
 * was launched with, or a blank document.
 */
import { useEffect, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useWindow } from '@/shell/window/WindowContext';
import { basename } from '@/system/fs/paths';

import { pastePlugin } from '../features/clipboard/paste';
import { commentKeymap, commentsPlugin } from '../features/comments/plugin';
import { fontKeymap } from '../features/font/keymap';
import { searchPlugin } from '../features/find/highlight';
import { findKeymap } from '../features/find/keymap';
import { StoryPlugins } from '../features/headers/storyPlugins';
import { formatPainter, painterKeymap } from '../features/formatPainter/painter';
import { linkClicks, linkKeymap } from '../features/links/keymap';
import { listAutoFormat } from '../features/lists/autoFormat';
import { listKeymap } from '../features/lists/keymap';
import { listMarkersPlugin } from '../features/lists/listMarkers';
import { borderGroups } from '../features/paragraph/borderGroups';
import { formattingMarks } from '../features/paragraph/formattingMarks';
import { paragraphKeymap } from '../features/paragraph/keymap';
import { tabLayout } from '../features/paragraph/tabLayout';
import { styleKeymap } from '../features/styles/keymap';
import { symbolKeymap } from '../features/symbols/keymap';
import { basePlugins } from '../shared/editor/base';
import {
  createWriterStore,
  isDirty,
  WriterContext,
  type WriterStore,
} from '../shared/editor/store';
import { createDocument } from '../shared/model/document';

import { Workspace } from './Workspace';
import styles from './Workspace.module.css';

/**
 * Features' keymaps come before the base editing ones, so they win.
 * Headers and footers are edited with the same, less comments.
 */
const writerPlugins = ({ comments = true } = {}) => [
  fontKeymap(),
  painterKeymap(),
  paragraphKeymap(),
  styleKeymap(),
  findKeymap(),
  symbolKeymap(),
  linkKeymap(),
  linkClicks(),
  ...(comments ? [commentKeymap(), commentsPlugin()] : []),
  // Ahead of the list keys, so Backspace takes back an AutoFormat first.
  ...listAutoFormat(),
  listKeymap(),
  ...basePlugins(),
  pastePlugin(),
  formatPainter(),
  borderGroups(),
  tabLayout(),
  formattingMarks(),
  listMarkersPlugin(),
  searchPlugin(),
];

const storyPlugins = () => writerPlugins({ comments: false });

function Editor({ store }: { store: WriterStore }) {
  const window = useWindow();

  useEffect(() => {
    const title = () => {
      const state = store.getState();
      window.setTitle(`${state.name}${isDirty(state) ? ' — Edited' : ''}`);
    };
    title();
    return store.subscribe((state, previous) => {
      if (state.name !== previous.name || state.editor.doc !== previous.editor.doc) title();
    });
  }, [store, window]);

  return (
    <WriterContext.Provider value={store}>
      <StoryPlugins.Provider value={storyPlugins}>
        <Workspace />
      </StoryPlugins.Provider>
    </WriterContext.Provider>
  );
}

export default function WriterApp({ args }: AppProps) {
  const window = useWindow();
  const path = typeof args?.path === 'string' ? args.path : null;
  const [store] = useState<WriterStore | null>(() =>
    path ? null : createWriterStore(createDocument(), writerPlugins(), null, 'Document1'),
  );

  if (store) return <Editor store={store} />;
  return (
    <div
      className={styles.workspace}
      onPointerDown={(event) => window.startDrag(event)}
      onDoubleClick={() => window.toggleMaximize()}
    >
      <div className={styles.placeholder} role="alert">
        {`“${path ? basename(path) : ''}” couldn’t be opened. Writer can’t read this kind of file yet.`}
      </div>
    </div>
  );
}
