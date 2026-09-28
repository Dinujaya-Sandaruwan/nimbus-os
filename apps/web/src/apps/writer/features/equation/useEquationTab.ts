import { useEffect } from 'react';

import { activeEditor, useWriter, useWriterStore } from '../../shared/editor/store';

import { equationAt } from './equations';

/**
 * Whether the Equation tab belongs on the ribbon: while an equation is
 * selected to type in. Selecting one brings the tab forward, as in Word,
 * and leaving it puts the ribbon back on Home.
 */
export function useEquationTab(): boolean {
  const store = useWriterStore();
  const open = useWriter((state) => equationAt(activeEditor(state)) !== null);

  useEffect(() => {
    const { tab, set } = store.getState();
    if (open) set({ tab: 'equation' });
    else if (tab === 'equation') set({ tab: 'home' });
  }, [store, open]);

  return open;
}
