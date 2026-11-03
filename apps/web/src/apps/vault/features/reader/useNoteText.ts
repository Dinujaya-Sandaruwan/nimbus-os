import { useEffect, useState, useSyncExternalStore } from 'react';

import { decodeNote } from '../../shared/decode';

import type { ReaderEnv } from './env';

export interface NoteText {
  /** Null while loading, and for a note that can't be shown. */
  text: string | null;
  loading: boolean;
}

/**
 * Another note's text, for showing inside this one. The index's copy stays current
 * as the note changes; until it has one, it's read here. `skip` leaves it unread.
 */
export function useNoteText(
  to: string,
  { index, io, root }: Pick<ReaderEnv, 'index' | 'io' | 'root'>,
  skip = false,
): NoteText {
  const held = useSyncExternalStore(index.subscribe, () => index.textOf(to));
  const [read, setRead] = useState<{ to: string; text: string | null } | null>(null);
  const need = held === null && read?.to !== to && !skip;
  useEffect(() => {
    if (!need) return;
    let cancelled = false;
    io.read(`${root}/${to}`).then(
      (bytes) => {
        if (!cancelled) setRead({ to, text: decodeNote(bytes)?.text ?? null });
      },
      () => {
        if (!cancelled) setRead({ to, text: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [need, io, root, to]);

  return {
    text: held ?? (read?.to === to ? read.text : null),
    loading: held === null && read?.to !== to,
  };
}
