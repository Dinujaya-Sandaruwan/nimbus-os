import { describe, expect, it, vi } from 'vitest';

import { command, commandsFromMenus, rankCommands } from './commands';

const noop = () => undefined;
const names = (list: readonly { name: string }[]) => list.map(({ name }) => name);

describe('commandsFromMenus', () => {
  it('names each item after its menu and keeps its shortcut and tick', () => {
    const run = vi.fn();
    const [first, second] = commandsFromMenus([
      {
        label: 'File',
        entries: [
          { label: 'New Note', shortcut: '⌥⇧N', onSelect: run },
          { label: 'Sidebar', checked: false, onSelect: noop },
        ],
      },
    ]);
    expect(first).toMatchObject({ id: 'File: New Note', name: 'File: New Note', shortcut: '⌥⇧N' });
    expect(second).toMatchObject({ name: 'File: Sidebar', checked: false });
    first?.run();
    expect(run).toHaveBeenCalledOnce();
  });

  it('leaves out separators, headers, greyed-out items and items that do nothing', () => {
    const list = commandsFromMenus([
      {
        label: 'View',
        entries: [
          { type: 'separator' },
          { type: 'header', label: 'Heading' },
          { label: 'Greyed', disabled: true, onSelect: noop },
          { label: 'Inert' },
          { label: 'Graph', onSelect: noop },
        ],
      },
    ]);
    expect(names(list)).toEqual(['View: Graph']);
  });

  it('reaches into submenus', () => {
    const list = commandsFromMenus([
      {
        label: 'View',
        entries: [{ label: 'Sort', submenu: [{ label: 'By Name', onSelect: noop }] }],
      },
    ]);
    expect(names(list)).toEqual(['View: Sort: By Name']);
  });
});

describe('rankCommands', () => {
  const list = ['Go: Back', 'File: New Note', 'File: New Folder', 'View: Graph'].map((name) =>
    command(name, noop),
  );

  it('with no query, lists the latest first and the rest by name', () => {
    expect(names(rankCommands(' ', list, ['View: Graph', 'Go: Back']))).toEqual([
      'View: Graph',
      'Go: Back',
      'File: New Folder',
      'File: New Note',
    ]);
  });

  it('matches letters in order and says where they fell', () => {
    const ranked = rankCommands('nwnt', list, []);
    expect(names(ranked)).toEqual(['File: New Note']);
    expect(ranked[0]?.positions.map((at) => 'File: New Note'[at]).join('')).toBe('NwNt');
  });

  it('finds a command by its menu too', () => {
    expect(names(rankCommands('file new', list, []))).toEqual([
      'File: New Note',
      'File: New Folder',
    ]);
  });

  it('breaks a close call for what was run lately', () => {
    expect(names(rankCommands('new', list, ['File: New Folder']))[0]).toBe('File: New Folder');
  });

  it('finds nothing for letters that are not there', () => {
    expect(rankCommands('zzz', list, [])).toEqual([]);
  });
});
