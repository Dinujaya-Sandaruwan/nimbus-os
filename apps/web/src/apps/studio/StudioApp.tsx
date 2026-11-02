/**
 * Studio: a layered picture editor. Opens the file it was launched with or
 * a new document it was asked for, or else shows the start page.
 */
import { useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useCloseGuard, useWindow } from '@/shell/window/WindowContext';
import { basename } from '@/system/fs/paths';

import {
  confirmDiscard,
  createFromSpec,
  loadFile,
  readNewDocumentSpec,
  type NewDocumentSpec,
} from './commands/file';
import type { Doc } from './engine/document';
import { openNotice } from './io/files';
import { createStudioStore, isDirty, StudioContext, type StudioStore } from './state/store';
import { Spinner } from './ui/Spinner';
import { StartPage, type StartChoice } from './ui/StartPage';
import { Workspace } from './ui/Workspace';
import styles from './ui/Workspace.module.css';

type Loaded =
  | { kind: 'start' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; doc: Doc; path: string | null; name: string };

function useInitialDocument(path: string | null, spec: NewDocumentSpec | null): Loaded {
  const [loaded, setLoaded] = useState<Loaded>(() => {
    if (path) return { kind: 'loading' };
    if (spec) return { kind: 'ready', doc: createFromSpec(spec), path: null, name: spec.name };
    return { kind: 'start' };
  });
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    loadFile(path)
      .then((doc) => !cancelled && setLoaded({ kind: 'ready', doc, path, name: basename(path) }))
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoaded({
          kind: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [path]);
  return loaded;
}

function Editor({ store }: { store: StudioStore }) {
  const window = useWindow();
  const ctx = useMemo(() => ({ store, windowId: window.id }), [store, window.id]);

  useEffect(() => {
    const title = () => {
      const state = store.getState();
      window.setTitle(`${state.name}${isDirty(state) ? ' — Edited' : ''}`);
    };
    title();
    return store.subscribe((state, previous) => {
      if (state.name !== previous.name || isDirty(state) !== isDirty(previous)) title();
    });
  }, [store, window]);

  useCloseGuard(() => confirmDiscard(ctx));

  useEffect(() => {
    // For checking pixels from the console or a test script.
    if (import.meta.env.DEV)
      Object.assign(globalThis, { __studio: { store, windowId: window.id } });
  }, [store, window.id]);

  return (
    <StudioContext.Provider value={store}>
      <Workspace />
    </StudioContext.Provider>
  );
}

export default function StudioApp({ args }: AppProps) {
  const window = useWindow();
  const path = typeof args?.path === 'string' ? args.path : null;
  const [spec] = useState(() => readNewDocumentSpec(args?.newDocument));
  const loaded = useInitialDocument(path, spec);
  const [store, setStore] = useState<StudioStore | null>(null);

  if (loaded.kind === 'ready' && !store) {
    const opened = createStudioStore(loaded.doc, loaded.path, loaded.name);
    opened.getState().setStatus(openNotice(loaded.doc));
    setStore(opened);
  }

  const choose = (choice: StartChoice) => {
    const next = createStudioStore(choice.doc, choice.path, choice.name);
    next.getState().setStatus(openNotice(choice.doc));
    if (choice.askSize) next.getState().set({ dialog: { kind: 'new-document' } });
    setStore(next);
  };

  if (store) return <Editor store={store} />;
  if (loaded.kind === 'start') return <StartPage onChoose={choose} />;
  return (
    <div
      className={styles.workspace}
      onPointerDown={(event) => window.startDrag(event)}
      onDoubleClick={() => window.toggleMaximize()}
    >
      <div className={styles.placeholder} role={loaded.kind === 'error' ? 'alert' : undefined}>
        {loaded.kind === 'error' ? (
          `“${path ? basename(path) : ''}” couldn’t be opened. ${loaded.message}`
        ) : (
          <span>
            <Spinner /> Opening {path ? basename(path) : ''}…
          </span>
        )}
      </div>
    </div>
  );
}
