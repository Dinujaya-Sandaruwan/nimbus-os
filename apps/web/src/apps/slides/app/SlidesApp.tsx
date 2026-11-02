/**
 * Slides: presentations modelled on Microsoft PowerPoint. Opens the deck it
 * was launched with, or a new one on the start page.
 */
import { useEffect, useMemo, useState } from 'react';
import type { StoreApi } from 'zustand';

import type { AppProps } from '@/apps/types';
import { useWindow } from '@/shell/window/WindowContext';
import { basename } from '@/system/fs/paths';

import { FileContextValue } from '../features/file/context';
import { describeProblem, loadDeck, openedAs } from '../features/file/load';
import { SaveGuard } from '../features/file/SaveGuard';
import { templateById } from '../features/file/templates';
import { createSlidesStore, isDirty, SlidesContext, type SlidesState } from '../shared/store/store';
import { Spinner } from '../shared/ui/Spinner';

import { FORMATS } from './formats';
import { Workspace } from './Workspace';
import styles from './Workspace.module.css';

type Store = StoreApi<SlidesState>;

function Slides({ store }: { store: Store }) {
  const window = useWindow();
  const file = useMemo(
    () => ({ store, windowId: window.id, formats: FORMATS }),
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
        state.deck !== previous.deck ||
        state.saved !== previous.saved
      )
        title();
    });
  }, [store, window]);

  return (
    <SlidesContext.Provider value={store}>
      <FileContextValue.Provider value={file}>
        <Workspace />
        <SaveGuard />
      </FileContextValue.Provider>
    </SlidesContext.Provider>
  );
}

type Opening = { store: Store } | { title: string; message: string } | null;

export default function SlidesApp({ args }: AppProps) {
  const window = useWindow();
  const path = typeof args?.path === 'string' ? args.path : null;
  const [opening, setOpening] = useState<Opening>(() => {
    if (path) return null;
    const template = typeof args?.template === 'string' ? templateById(args.template) : undefined;
    if (template)
      return {
        store: createSlidesStore({
          deck: template.build(),
          name: template.id === 'blank' ? 'Presentation1' : `${template.name}1`,
        }),
      };
    return { store: createSlidesStore({ name: 'Presentation1', backstage: 'new' }) };
  });

  useEffect(() => {
    if (!path) return;
    let live = true;
    loadDeck(path, FORMATS).then(
      ({ deck, warnings }) => {
        if (live)
          setOpening({
            store: createSlidesStore({
              deck,
              ...openedAs(path),
              notice: warnings.length ? warnings.join(' ') : null,
            }),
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

  if (opening && 'store' in opening) return <Slides store={opening.store} />;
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
          <span className={styles.opening}>
            <Spinner size={16} />
            Opening “{name}”…
          </span>
        )}
      </div>
    </div>
  );
}
