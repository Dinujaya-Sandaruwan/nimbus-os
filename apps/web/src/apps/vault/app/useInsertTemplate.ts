import { useCallback, useRef, useState } from 'react';

import { reportError } from '@/system/fs/operations';

import type { NoteEditorHandle } from '../features/editor/NoteEditor';
import { applyTemplate } from '../features/templates/apply';
import { applyChanges, templateChanges } from '../features/templates/insert';
import { decodeNote } from '../shared/decode';
import { noteTitle } from '../shared/resolve';
import { readVaultSettings, type VaultSettings } from '../shared/settings';

import type { Engine } from './useEngine';

interface Picking {
  note: string;
  settings: VaultSettings;
}

/** Choosing a template for a note, then putting it in at the caret. */
export function useInsertTemplate(
  { io, root, store }: Engine,
  track: <T>(work: Promise<T>) => Promise<T>,
) {
  const editor = useRef<NoteEditorHandle | null>(null);
  const [picking, setPicking] = useState<Picking | null>(null);

  const prepare = useCallback(
    async (note: string) => {
      setPicking({ note, settings: await track(readVaultSettings(io, root)) });
    },
    [io, root, track],
  );

  const insert = useCallback(
    (template: string) => {
      if (!picking) return;
      const { note, settings } = picking;
      setPicking(null);
      const work = async () => {
        const decoded = decodeNote(await io.read(`${root}/${template}`));
        if (!decoded) throw new Error('It isn’t text.');
        const rendered = applyTemplate(decoded.text, {
          title: noteTitle(note),
          now: new Date(),
          dateFormat: settings.templateDateFormat,
          timeFormat: settings.templateTimeFormat,
        });
        const handle = editor.current;
        if (handle?.rel === note) {
          handle.edit((text, selection) => templateChanges(text, selection, rendered));
          return;
        }
        // Being read, the note has no caret, so it goes on the end.
        const { text } = store.get(note);
        const end = { from: text.length, to: text.length };
        store.edit(
          note,
          applyChanges(text, templateChanges(text, end, rendered, { ownLine: true })),
        );
      };
      void track(
        work().catch((error: unknown) => reportError('Couldn’t insert the template', error)),
      );
    },
    [io, picking, root, store, track],
  );

  return { editor, picking, prepare, insert };
}
