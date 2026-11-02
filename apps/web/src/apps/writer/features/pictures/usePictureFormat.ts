import { useEffect } from 'react';

import { activeEditor, useWriter, useWriterStore } from '../../shared/editor/store';

import { pictureAt } from './pictureCommands';

/**
 * Whether Picture Format belongs on the ribbon: while a picture is selected.
 * Leaving the picture puts the ribbon back on Home.
 */
export function usePictureFormat(): boolean {
  const store = useWriterStore();
  const open = useWriter((state) => pictureAt(activeEditor(state)) !== null);

  useEffect(() => {
    const { tab, set } = store.getState();
    if (!open && tab === 'picture-format') set({ tab: 'home' });
  }, [store, open]);

  return open;
}
