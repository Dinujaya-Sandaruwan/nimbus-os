/**
 * Writer: a word processor modelled on Microsoft Word. Opens the Word
 * document it was launched with, or a blank one.
 */
import type { Node as PMNode } from 'prosemirror-model';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useCloseGuard, useWindow } from '@/shell/window/WindowContext';
import { useSessionStore } from '@/stores/session';
import { basename } from '@/system/fs/paths';

import { pastePlugin } from '../features/clipboard/paste';
import { commentKeymap, commentsPlugin } from '../features/comments/plugin';
import { readDocx } from '../features/docx/read/docx';
import { writeDocx } from '../features/docx/write/docx';
import { dropCapPlugin } from '../features/dropcap/dropCap';
import { equationKeymap, equationPlugin } from '../features/equation/plugin';
import { fontKeymap } from '../features/font/keymap';
import { searchPlugin } from '../features/find/highlight';
import { findKeymap } from '../features/find/keymap';
import type { FieldContext } from '../features/fields/fields';
import { fieldKeymap } from '../features/fields/keymap';
import { FileContextValue } from '../features/file/context';
import { loadDocument, type FileFormat } from '../features/file/io';
import { useAutoSave } from '../features/file/autoSave';
import { confirmClose, type FileContext } from '../features/file/save';
import { formatPainter, painterKeymap } from '../features/formatPainter/painter';
import { helpKeymap } from '../features/help/keymap';
import { linkClicks, linkKeymap } from '../features/links/keymap';
import { proofingKeymap } from '../features/proofing/keymap';
import { spellingPlugin } from '../features/proofing/spelling';
import { autoCorrect } from '../features/autocorrect/autoCorrect';
import { listAutoFormat } from '../features/lists/autoFormat';
import { listKeymap } from '../features/lists/keymap';
import { listMarkersPlugin } from '../features/lists/listMarkers';
import { noteKeymap } from '../features/notes/keymap';
import { borderGroups } from '../features/paragraph/borderGroups';
import { formattingMarks } from '../features/paragraph/formattingMarks';
import { paragraphKeymap } from '../features/paragraph/keymap';
import { tabLayout } from '../features/paragraph/tabLayout';
import { readHtml } from '../features/convert/readHtml';
import { readMarkdown } from '../features/convert/readMarkdown';
import { readRtf } from '../features/convert/readRtf';
import { readText } from '../features/convert/readText';
import { readPdf } from '../features/pdf/read/read';
import { styleKeymap } from '../features/styles/keymap';
import { symbolKeymap } from '../features/symbols/keymap';
import { drawTextBoxPlugin } from '../features/textbox/draw';
import { picturePlugin } from '../features/pictures/plugin';
import { textBoxKeymap, textBoxPlugin } from '../features/textbox/plugin';
import { basePlugins } from '../shared/editor/base';
import { StoryPlugins } from '../shared/editor/story';
import {
  createWriterStore,
  isDirty,
  WriterContext,
  type WriterStore,
} from '../shared/editor/store';
import { Spinner } from '../shared/editor/Spinner';
import { documentFromTemplate } from '../shared/model/templates';

import { Workspace } from './Workspace';
import styles from './Workspace.module.css';

/** Writer's own format, Word's, and PDFs, converted as they're opened. */
const DOCX: FileFormat = {
  read: readDocx,
  write: writeDocx,
  imports: {
    pdf: readPdf,
    // A template opens as a new document to save, as it does in Word.
    dotx: (bytes) => Promise.resolve(readDocx(bytes)),
    txt: readText,
    text: readText,
    md: readMarkdown,
    markdown: readMarkdown,
    html: readHtml,
    htm: readHtml,
    rtf: readRtf,
  },
};

/** What fields read from outside the document: the time and the file's name. */
const fieldContext = (store: WriterStore): FieldContext => ({
  now: new Date(),
  fileName: store.getState().name,
});

/**
 * Features' keymaps come before the base editing ones, so they win.
 * Headers, footers and notes are edited with the same, less comments and
 * new notes, which belong to the body.
 */
const writerPlugins = ({
  comments = true,
  fields,
}: {
  comments?: boolean;
  fields: () => FieldContext;
}) => [
  fontKeymap(),
  painterKeymap(),
  paragraphKeymap(),
  styleKeymap(),
  // Before Go To's Ctrl+G, which Ctrl+Shift+G falls back to when a key is sent lowercase.
  proofingKeymap(),
  helpKeymap(),
  findKeymap(),
  symbolKeymap(),
  equationKeymap(),
  fieldKeymap(fields),
  textBoxKeymap(),
  linkKeymap(),
  linkClicks(),
  ...(comments ? [commentKeymap(), commentsPlugin(), noteKeymap()] : []),
  // Ahead of the list keys, so Backspace takes back an AutoFormat first.
  ...listAutoFormat(),
  ...autoCorrect(),
  listKeymap(),
  ...basePlugins(),
  pastePlugin(),
  formatPainter(),
  borderGroups(),
  tabLayout(),
  formattingMarks(),
  listMarkersPlugin(),
  dropCapPlugin(),
  equationPlugin(),
  textBoxPlugin(),
  picturePlugin(),
  drawTextBoxPlugin(),
  searchPlugin(),
  spellingPlugin(),
];

function Editor({ store }: { store: WriterStore }) {
  const window = useWindow();
  const storyPlugins = useCallback(
    () => writerPlugins({ comments: false, fields: () => fieldContext(store) }),
    [store],
  );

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

  const file = useMemo<FileContext>(
    () => ({ store, windowId: window.id, format: DOCX }),
    [store, window.id],
  );
  useCloseGuard(() => confirmClose(file));
  useAutoSave(file);

  return (
    <WriterContext.Provider value={store}>
      <FileContextValue.Provider value={file}>
        <StoryPlugins.Provider value={storyPlugins}>
          <Workspace />
        </StoryPlugins.Provider>
      </FileContextValue.Provider>
    </WriterContext.Provider>
  );
}

/** A window's store, for a document opened from `path` or a new one. */
function createStore(doc: PMNode, path: string | null, name: string): WriterStore {
  const plugins = writerPlugins({ fields: () => fieldContext(store) });
  const store = createWriterStore(doc, plugins, path, name);
  return store;
}

type Opening = { store: WriterStore } | { error: string } | null;

export default function WriterApp({ args }: AppProps) {
  const window = useWindow();
  const path = typeof args?.path === 'string' ? args.path : null;
  const [opening, setOpening] = useState<Opening>(() =>
    path
      ? null
      : {
          store: createStore(
            documentFromTemplate(typeof args?.template === 'string' ? args.template : null, {
              author: useSessionStore.getState().displayName,
            }),
            null,
            'Document1',
          ),
        },
  );

  useEffect(() => {
    if (!path) return;
    let live = true;
    loadDocument(path, DOCX).then(
      (doc) => {
        if (live) setOpening({ store: createStore(doc, path, basename(path)) });
      },
      (error: unknown) => {
        if (live) setOpening({ error: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      live = false;
    };
  }, [path]);

  if (opening && 'store' in opening) return <Editor store={opening.store} />;
  const name = path ? basename(path) : '';
  return (
    <div
      className={styles.workspace}
      onPointerDown={(event) => window.startDrag(event)}
      onDoubleClick={() => window.toggleMaximize()}
    >
      <div className={styles.placeholder} role={opening ? 'alert' : 'status'}>
        {opening ? (
          `“${name}” couldn’t be opened. ${opening.error}`
        ) : (
          <span className={styles.opening}>
            <Spinner />
            Opening “{name}”…
          </span>
        )}
      </div>
    </div>
  );
}
