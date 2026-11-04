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

describe('rankCommands with something risky', () => {
  const close = command('File: Close Tab', () => undefined);
  const trash = command('Note: Move to Trash', () => undefined);
  const edit = command('View: Editing', () => undefined);
  const graph = command('View: Graph', () => undefined);
  const list = [close, trash, edit, graph];
  const top = (query: string, recents: string[] = []) => rankCommands(query, list, recents)[0]?.id;

  it('never opens on it, even when it was the last one run', () => {
    expect(top('')).toBe(edit.id);
    expect(top('', [close.id])).toBe(edit.id);
  });

  it('puts a loose match on it below a safe one', () => {
    expect(top('t')).not.toBe(close.id);
    expect(top('t')).not.toBe(trash.id);
  });

  it('still comes first when its name is typed', () => {
    expect(top('close')).toBe(close.id);
    expect(top('trash')).toBe(trash.id);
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

  it('puts the words as typed ahead of the same letters scattered about', () => {
    const named = ['Note: Show in Files', 'File: New Note'].map((name) => command(name, noop));
    expect(names(rankCommands('new note', named, []))[0]).toBe('File: New Note');
  });

  it('puts a command that does the word ahead of one only in that menu', () => {
    const named = ['Edit: Find in Note', 'Note: Toggle Read and Edit'].map((name) =>
      command(name, noop),
    );
    expect(names(rankCommands('edit', named, []))[0]).toBe('Note: Toggle Read and Edit');
    expect(names(rankCommands('toggle read', named, []))[0]).toBe('Note: Toggle Read and Edit');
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
