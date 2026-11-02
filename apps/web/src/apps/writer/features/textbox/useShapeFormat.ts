import { useEffect, useRef } from 'react';

import { activeEditor, useWriter, useWriterStore } from '../../shared/editor/store';

import { isDrawing } from './draw';
import { textBoxAt } from './textBox';

/**
 * Whether Shape Format belongs on the ribbon: while a text box is selected
 * or typed in. A box just drawn brings the tab forward, as in Word, and
 * leaving the box puts the ribbon back on Home.
 */
export function useShapeFormat(): boolean {
  const store = useWriterStore();
  const open = useWriter((state) => textBoxAt(activeEditor(state)) !== null);
  const drawing = useWriter((state) => isDrawing(state.editor));
  const wasDrawing = useRef(drawing);

  useEffect(() => {
    const { tab, set } = store.getState();
    if (!open && tab === 'shape-format') set({ tab: 'home' });
    if (open && wasDrawing.current && !drawing) set({ tab: 'shape-format' });
    wasDrawing.current = drawing;
  }, [store, open, drawing]);

  return open;
}
