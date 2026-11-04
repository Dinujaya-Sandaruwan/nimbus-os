import { matchWords } from '../../shared/fuzzy';

import type { MenuBarMenu } from '@/shell/menubar/app-menus';
import { isAction, type MenuEntry } from '@/shell/menu/types';

export interface Command {
  /** What it's remembered by; also the name, since no two are alike. */
  id: string;
  name: string;
  /** How the key is written, e.g. "⌘E". */
  shortcut?: string;
  /** On right now, for commands that switch something on and off. */
  checked?: boolean;
  run: () => void;
}

export interface RankedCommand extends Command {
  /** Which of the name's letters matched. */
  positions: number[];
}

/** A little more for what was run lately, as that's often what's wanted again. */
const RECENT_BONUS = 4;

/** For the words typed appearing as they are in what the command does, not its menu's name. */
const LABEL_BONUS = 40;

const hasInLabel = (name: string, query: string) =>
  name
    .slice(name.indexOf(': ') + 1)
    .toLowerCase()
    .includes(query.trim().toLowerCase().replace(/\s+/g, ' '));

/** What closes or throws something away, which Return must not run by accident. */
const RISKY = /\b(close|trash|delete|remove)\b/i;

/** Enough that a loose match on one of those comes second, and typing its name doesn't. */
const RISKY_PENALTY = 12;

export const command = (
  name: string,
  run: () => void,
  more: Pick<Command, 'shortcut' | 'checked'> = {},
): Command => ({ id: name, name, run, ...more });

/**
 * Every menu item as a command, so nothing in the menus can be missing from the
 * palette. What's greyed out now is left out, as Obsidian does: a palette full of
 * commands that do nothing isn't worth searching.
 */
export function commandsFromMenus(menus: readonly MenuBarMenu[]): Command[] {
  const walk = (entries: readonly MenuEntry[], path: string): Command[] =>
    entries.flatMap((entry) => {
      if (!isAction(entry) || entry.disabled) return [];
      const name = `${path}: ${entry.label}`;
      if (entry.submenu) return walk(entry.submenu, name);
      const run = entry.onSelect;
      if (!run) return [];
      return [
        command(name, run, {
          ...(entry.shortcut ? { shortcut: entry.shortcut } : {}),
          ...(entry.checked !== undefined ? { checked: entry.checked } : {}),
        }),
      ];
    });
  return menus.flatMap((menu) => walk(menu.entries, menu.label));
}

/**
 * The commands a query could mean. Without one: the ones run lately, then the
 * rest by name. With one: the best fuzzy match on the name. Either way the top row
 * is what Return runs, so a risky command is only there if its name was typed.
 */
export function rankCommands(
  query: string,
  commands: readonly Command[],
  recents: readonly string[],
): RankedCommand[] {
  const lately = new Map(recents.map((id, order) => [id, order]));
  if (!query.trim()) {
    const rank = ({ id }: Command) => lately.get(id) ?? Infinity;
    const risky = ({ name }: Command) => (RISKY.test(name) ? 1 : 0);
    return [...commands]
      .sort((a, b) => {
        if (risky(a) !== risky(b)) return risky(a) - risky(b);
        return rank(a) === rank(b) ? a.name.localeCompare(b.name) : rank(a) - rank(b);
      })
      .map((item) => ({ ...item, positions: [] }));
  }
  return commands
    .flatMap((item) => {
      const match = matchWords(query, item.name);
      if (!match) return [];
      const score =
        match.score +
        (hasInLabel(item.name, query) ? LABEL_BONUS : 0) +
        (lately.has(item.id) ? RECENT_BONUS : 0) -
        (RISKY.test(item.name) ? RISKY_PENALTY : 0);
      return [{ item: { ...item, positions: match.positions }, score }];
    })
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .map(({ item }) => item);
}
