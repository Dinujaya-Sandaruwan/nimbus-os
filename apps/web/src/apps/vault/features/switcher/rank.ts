import { matchWords } from '../../shared/fuzzy';
import type { NoteFacts } from '../../shared/markdown/facts';
import { folderOf, noteTitle } from '../../shared/resolve';
import type { VaultFile } from '../../shared/types';

export interface RankedNote {
  rel: string;
  title: string;
  folder: string;
  /** Which of the title's letters matched. */
  positions: number[];
  /** The alias that matched, when the title didn't. */
  alias: string | null;
}

const LIMIT = 60;

/** A little more for a note opened recently, as that's often the one wanted. */
const RECENT_BONUS = 8;

const present = (
  rel: string,
  positions: number[] = [],
  alias: string | null = null,
): RankedNote => ({
  rel,
  title: noteTitle(rel),
  folder: folderOf(rel),
  positions,
  alias,
});

/**
 * The notes a query could mean. Without one: the most recently opened, then the
 * newest. With one: the best fuzzy match on a note's name, aliases or path.
 */
export function rankNotes(
  query: string,
  files: Iterable<VaultFile>,
  facts: ReadonlyMap<string, NoteFacts>,
  recents: readonly string[],
): RankedNote[] {
  const notes = [...files].filter((file) => file.isNote);
  const recency = new Map(recents.map((rel, index) => [rel, index]));

  if (!query.trim()) {
    return notes
      .sort((a, b) => {
        const left = recency.get(a.rel) ?? Infinity;
        const right = recency.get(b.rel) ?? Infinity;
        return left === right ? b.mtime - a.mtime : left - right;
      })
      .slice(0, LIMIT)
      .map((file) => present(file.rel));
  }

  const scored: { note: RankedNote; score: number }[] = [];
  for (const { rel } of notes) {
    const title = noteTitle(rel);
    const onTitle = matchWords(query, title);
    let best = onTitle ? onTitle.score + 2 : -Infinity;
    let positions = onTitle?.positions ?? [];
    let alias: string | null = null;
    for (const name of facts.get(rel)?.aliases ?? []) {
      const onAlias = matchWords(query, name);
      if (onAlias && onAlias.score > best) {
        best = onAlias.score;
        positions = [];
        alias = name;
      }
    }
    if (best === -Infinity) {
      const onPath = matchWords(query, rel);
      if (!onPath) continue;
      best = onPath.score - 4;
    }
    const recent = recency.has(rel) ? RECENT_BONUS : 0;
    scored.push({ note: present(rel, positions, alias), score: best + recent });
  }
  scored.sort((a, b) => b.score - a.score || a.note.rel.localeCompare(b.note.rel));
  return scored.slice(0, LIMIT).map(({ note }) => note);
}

/**
 * Whether Return can make a new note without surprising anyone: no note shares a word
 * with what was typed. If one does, it's likelier that note was meant, misremembered.
 */
export function createIsExpected(query: string, files: Iterable<VaultFile>): boolean {
  const wordsOf = (text: string) =>
    (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => word.length >= 3);
  const typed = new Set(wordsOf(query));
  for (const { rel, isNote } of files) {
    if (isNote && wordsOf(noteTitle(rel)).some((word) => typed.has(word))) return false;
  }
  return true;
}

/** Whether no note has exactly this name, so offering to create one makes sense. */
export function canCreate(query: string, notes: readonly RankedNote[]): boolean {
  const name = query.trim().toLowerCase();
  if (!name || /[\\:*?"<>|]/.test(name)) return false;
  return !notes.some(
    (note) => note.title.toLowerCase() === name || note.rel.toLowerCase() === name,
  );
}
