/**
 * Puts right every note that links to something just moved, so a rename or a drag
 * in the tree never leaves broken links behind.
 */
import { changeNote, type NoteVault } from '../../shared/data/changeNote';
import type { VaultIndex } from '../../shared/data/VaultIndex';
import type { NoteFacts } from '../../shared/markdown/facts';
import { isNote, movedPath, Resolver } from '../../shared/resolve';

import { rewriteLinks, type Move, type MoveWorld } from './rewriteLinks';

/** What the index knew just before the move, since it moves on once it hears of it. */
export interface BeforeMove {
  files: readonly string[];
  facts: ReadonlyMap<string, NoteFacts>;
}

export interface LinkUpdate {
  /** Notes changed, or that would change if `write` is off. */
  changed: number;
  /** Notes that needed changing but couldn't be written, by where they are now. */
  failed: string[];
}

export function beforeMove(index: VaultIndex): BeforeMove {
  const { files, facts } = index.getSnapshot();
  return { files: [...files.keys()], facts: new Map(facts) };
}

const isInside = (rel: string, { from }: Move) => rel === from || rel.startsWith(`${from}/`);

/** Which notes might need changing, from what's known of their links without reading them. */
function candidates({ files, facts }: BeforeMove, world: MoveWorld): string[] {
  const { move, before, after } = world;
  // Facts don't list ordinary images, so moving a picture means looking everywhere.
  const anywhere = files.some((rel) => !isNote(rel) && isInside(rel, move));
  return files.filter((rel) => {
    if (!isNote(rel)) return false;
    const known = facts.get(rel);
    // Not read yet, or inside what moved, where relative links change too.
    if (anywhere || !known || isInside(rel, move)) return true;
    const home = movedPath(rel, move.from, move.to);
    return known.links.some(({ target }) => {
      const was = target ? before.resolve(target, rel) : null;
      if (was === null) return false;
      return after.resolve(target, home) !== movedPath(was, move.from, move.to);
    });
  });
}

/**
 * Call once the move has happened. With `write` off it only counts, for telling
 * someone whose vault is set not to update links what that's left behind.
 */
export async function updateLinks(
  vault: NoteVault,
  prior: BeforeMove,
  move: Move,
  write = true,
): Promise<LinkUpdate> {
  const world: MoveWorld = {
    move,
    before: new Resolver(prior.files),
    after: new Resolver(prior.files.map((rel) => movedPath(rel, move.from, move.to))),
  };
  const result: LinkUpdate = { changed: 0, failed: [] };
  // One at a time, as a low-end computer has the whole vault to get through.
  for (const rel of candidates(prior, world)) {
    try {
      const home = movedPath(rel, move.from, move.to);
      if (await changeNote(vault, home, (text) => rewriteLinks(text, rel, world), write)) {
        result.changed++;
      }
    } catch {
      result.failed.push(movedPath(rel, move.from, move.to));
    }
  }
  return result;
}

const notes = (count: number) => (count === 1 ? '1 note' : `${count} notes`);

/** What to tell someone after a move; null when no links were involved. */
export function linkUpdateMessage(
  { changed, failed }: LinkUpdate,
  wrote: boolean,
): { title: string; body?: string } | null {
  if (failed.length) {
    const named = failed.slice(0, 3).map((rel) => rel.replace(/\.md$/i, ''));
    const more = failed.length - named.length;
    return {
      title: `Couldn’t update links in ${notes(failed.length)}`,
      body: named.join(', ') + (more ? ` and ${more} more` : ''),
    };
  }
  if (!changed) return null;
  return wrote
    ? { title: `Updated links in ${notes(changed)}` }
    : {
        title: `${notes(changed)} still ${changed === 1 ? 'links' : 'link'} to the old name`,
        body: 'This vault is set not to update links automatically.',
      };
}
