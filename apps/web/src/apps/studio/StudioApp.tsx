/**
 * Studio: a layered picture editor. Opens the file it was launched with,
 * or a blank canvas.
 */
import { useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useCloseGuard, useWindow } from '@/shell/window/WindowContext';
import { basename } from '@/system/fs/paths';

import { confirmDiscard, loadFile } from './commands/file';
import { createDocument, type Doc } from './engine/document';
import { createStudioStore, isDirty, StudioContext, type StudioStore } from './state/store';
import { Workspace } from './ui/Workspace';
import styles from './ui/Workspace.module.css';

const BLANK = { width: 1280, height: 800 };

type Loaded =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; doc: Doc; path: string | null };

function useInitialDocument(path: string | null): Loaded {
  const [loaded, setLoaded] = useState<Loaded>(() =>
    path
      ? { kind: 'loading' }
      : { kind: 'ready', doc: createDocument(BLANK.width, BLANK.height), path: null },
  );
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    loadFile(path)
      .then((doc) => !cancelled && setLoaded({ kind: 'ready', doc, path }))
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

  return (
    <StudioContext.Provider value={store}>
      <Workspace />
    </StudioContext.Provider>
  );
}

export default function StudioApp({ args }: AppProps) {
  const window = useWindow();
  const path = typeof args?.path === 'string' ? args.path : null;
  const loaded = useInitialDocument(path);
  const [store, setStore] = useState<StudioStore | null>(null);

  if (loaded.kind === 'ready' && !store) {
    setStore(
      createStudioStore(loaded.doc, loaded.path, loaded.path ? basename(loaded.path) : 'Untitled'),
    );
  }

  if (store) return <Editor store={store} />;
  return (
    <div
      className={styles.workspace}
      onPointerDown={(event) => window.startDrag(event)}
      onDoubleClick={() => window.toggleMaximize()}
    >
      <div className={styles.placeholder} role={loaded.kind === 'error' ? 'alert' : undefined}>
        {loaded.kind === 'error'
          ? `“${path ? basename(path) : ''}” couldn’t be opened. ${loaded.message}`
          : `Opening ${path ? basename(path) : ''}…`}
      </div>
    </div>
  );
}
