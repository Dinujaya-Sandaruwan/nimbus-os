import { useCallback, useRef, type RefObject } from 'react';

import type { EditorAction } from '../features/editor/extensions';
import type { NoteEditorHandle } from '../features/editor/NoteEditor';

/** Asks the editor to do things, now or as it next appears. */
export function useEditorActions(editor: RefObject<NoteEditorHandle | null>) {
  const waiting = useRef<EditorAction | null>(null);
  const run = useCallback(
    (action: EditorAction) => {
      editor.current?.run(action);
    },
    [editor],
  );
  const whenOpen = useCallback((action: EditorAction) => {
    waiting.current = action;
  }, []);
  const take = useCallback(() => {
    const action = waiting.current;
    waiting.current = null;
    return action;
  }, []);
  return { run, whenOpen, take };
}
