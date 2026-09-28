/**
 * Montage: a video editor modelled on Premiere Pro. Each window edits one
 * project.
 */
import { useEffect, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useWindow } from '@/shell/window/WindowContext';

import { createProject } from '../shared/model/create';
import { disposePlayer } from '../shared/playback/player';
import { createMontageStore, isDirty, MontageContext } from '../shared/store/store';
import { Workspace } from './Workspace';

export default function MontageApp(_props: AppProps) {
  const window = useWindow();
  const [store] = useState(() => createMontageStore(createProject(), null, 'Untitled'));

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
