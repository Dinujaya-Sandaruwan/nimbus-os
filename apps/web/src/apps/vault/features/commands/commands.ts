import { fuzzyMatch } from '../../shared/fuzzy';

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
 * rest by name. With one: the best fuzzy match on the name.
 */
export function rankCommands(
  query: string,
  commands: readonly Command[],
  recents: readonly string[],
): RankedCommand[] {
  const lately = new Map(recents.map((id, order) => [id, order]));
  if (!query.trim()) {
    const rank = ({ id }: Command) => lately.get(id) ?? Infinity;
    return [...commands]
      .sort((a, b) => {
        return rank(a) === rank(b) ? a.name.localeCompare(b.name) : rank(a) - rank(b);
      })
      .map((item) => ({ ...item, positions: [] }));
  }
  return commands
    .flatMap((item) => {
      const match = fuzzyMatch(query, item.name);
      if (!match) return [];
      const score = match.score + (lately.has(item.id) ? RECENT_BONUS : 0);
      return [{ item: { ...item, positions: match.positions }, score }];
    })
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .map(({ item }) => item);
}
