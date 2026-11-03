import { reportError } from '@/system/fs/operations';

import { changeNote, type NoteVault } from '../../shared/data/changeNote';
import { noteTitle, type Resolver } from '../../shared/resolve';

export interface MentionPlace {
  /** The note that says it. */
  from: string;
  line: number;
  start: number;
  end: number;
  written: string;
}

/** A link to a note, by its name if that's enough to find it from there. */
function linkTo(rel: string, place: MentionPlace, resolver: Resolver): string {
  const title = noteTitle(rel);
  const name = resolver.resolve(title, place.from) === rel ? title : rel.replace(/\.md$/i, '');
  return place.written === name ? `[[${name}]]` : `[[${name}|${place.written}]]`;
}

/** Turns a mention into a link, leaving the note alone if it's changed under it. */
export async function linkMention(
  vault: NoteVault,
  resolver: Resolver,
  rel: string,
  place: MentionPlace,
): Promise<void> {
  const { from, line, start, end, written } = place;
  try {
    const changed = await changeNote(vault, from, (text) => {
      const rows = text.split('\n');
      const row = rows[line];
      if (row?.slice(start, end) !== written) return text;
      rows[line] = row.slice(0, start) + linkTo(rel, place, resolver) + row.slice(end);
      return rows.join('\n');
    });
    if (!changed) throw new Error('That note has changed since this was found.');
  } catch (error) {
    reportError('Couldn’t link that mention', error);
  }
}
