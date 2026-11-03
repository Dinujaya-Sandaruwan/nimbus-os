import type { EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';

import type { NoteTarget } from '../../shared/types';

import type { EnvRef } from './env';

/** Enough for a day of tabs; each one is a note's text and its undo history. */
const MAX_SESSIONS = 24;

/** A tab's editor, kept while it isn't showing, so undo and the caret survive switching away. */
export interface Session {
  state: EditorState;
  env: EnvRef;
  ratio: number;
  snapshot: ReturnType<EditorView['scrollSnapshot']>;
  target: NoteTarget | undefined;
}

const sessions = new Map<string, Session>();

export function takeSession(key: string): Session | undefined {
  const session = sessions.get(key);
  sessions.delete(key);
  return session;
}

export function keepSession(key: string, session: Session) {
  sessions.delete(key);
  sessions.set(key, session);
  while (sessions.size > MAX_SESSIONS) {
    const oldest = sessions.keys().next();
    if (oldest.done) break;
    sessions.delete(oldest.value);
  }
}

export interface TextChange {
  from: number;
  to: number;
  insert: string;
}

/** The one edit between two texts, so the caret and undo history outside it stay put. */
export function minimalChange(before: string, after: string): TextChange | null {
  if (before === after) return null;
  const longest = Math.min(before.length, after.length);
  let start = 0;
  while (start < longest && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < longest - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end++;
  }
  return {
    from: start,
    to: before.length - end,
    insert: after.slice(start, after.length - end),
  };
}
