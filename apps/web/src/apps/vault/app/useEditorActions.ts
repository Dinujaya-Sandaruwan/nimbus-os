import { useCallback, useRef, type RefObject } from 'react';

import type { EditorAction } from '../features/editor/extensions';
import type { NoteEditorHandle } from '../features/editor/NoteEditor';

/** Asks the editor to do things, now or as it next appears. */
export function useEditorActions(editor: RefObject<NoteEditorHandle | null>) {
  const waiting = useRef<EditorAction | null>(null);
  const typed = useRef('');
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
  /** Words that were meant for the note, typed before there was an editor to put them in. */
  const typeIn = useCallback(
    (text: string) => {
      if (editor.current) {
        editor.current.edit((_, { to }) => [{ from: to, to, insert: text }]);
      } else {
        typed.current += text;
      }
    },
    [editor],
  );
  const takeTyped = useCallback(() => {
    const text = typed.current;
    typed.current = '';
    return text;
  }, []);
  return { run, whenOpen, take, typeIn, takeTyped };
}
