import { isInTable } from 'prosemirror-tables';
import { useEffect } from 'react';

import { activeEditor, useWriter, useWriterStore } from '../../shared/editor/store';

/**
 * Whether Table Design and Table Layout belong on the ribbon: while the
 * cursor is in a table. They don't take the ribbon over on entering one, as
 * in Word, but leaving the table while on one puts the ribbon back on Home.
 */
export function useTableTabs(): boolean {
  const store = useWriterStore();
  const open = useWriter((state) => isInTable(activeEditor(state)));

  useEffect(() => {
    const { tab, set } = store.getState();
    if (!open && (tab === 'table-design' || tab === 'table-layout')) set({ tab: 'home' });
  }, [store, open]);

  return open;
}
