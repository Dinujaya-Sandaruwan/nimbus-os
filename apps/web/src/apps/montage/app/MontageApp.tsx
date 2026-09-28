/**
 * Montage: a video editor modelled on Premiere Pro. Each window edits one
 * project.
 */
import { useEffect, useRef, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useCloseGuard, useWindow } from '@/shell/window/WindowContext';

import { useAutosave } from '../features/autosave/useAutosave';
import { confirmDiscard, loadProject } from '../features/file/actions';
import { openMedia } from '../features/project/actions';
import { createProject } from '../shared/model/create';
import { disposePlayer } from '../shared/playback/player';
import { usePreferences } from '../shared/preferences';
import { createMontageStore, isDirty, MontageContext } from '../shared/store/store';
import { Workspace } from './Workspace';

export default function MontageApp({ windowId, args }: AppProps) {
  const window = useWindow();
  const [store] = useState(() =>
    createMontageStore(createProject(usePreferences.getState().newProject), null, 'Untitled'),
  );
  const path = typeof args?.path === 'string' ? args.path : null;

  // Opened with a .montage file: read it into the new window, once. Opened
  // with a video: import it into a new project with a sequence of it.
  const opened = useRef(false);
  useEffect(() => {
    if (!path || opened.current) return;
    opened.current = true;
    if (/\.montage$/i.test(path)) void loadProject(store, windowId, path);
    else void openMedia(store, windowId, path);
  }, [store, windowId, path]);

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

  useCloseGuard(() => confirmDiscard(store, windowId));
  useAutosave(store);

  // Stops playing and lets go of the audio device when the window closes.
  useEffect(
    () => () => {
      disposePlayer(store);
    },
    [store],
  );

  return (
    <MontageContext.Provider value={store}>
      <Workspace />
    </MontageContext.Provider>
  );
}
