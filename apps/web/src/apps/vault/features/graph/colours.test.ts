import { describe, expect, it } from 'vitest';

import { colourer, folderColours, legendOf, topFolder } from './colours';

describe('topFolder', () => {
  it('is the first part of the path', () => {
    expect(topFolder('Work/Deep/a.md')).toBe('Work');
    expect(topFolder('a.md')).toBe('');
  });
});

describe('folderColours', () => {
  it('gives folders different colours while there are enough to go round', () => {
    const rels = Array.from({ length: 8 }, (_, index) => `Folder ${index}/a.md`);
    expect(new Set(folderColours(rels).values()).size).toBe(8);
  });

  it('never shares a colour: past eight, only the biggest folders get one, biggest first', () => {
    const rels = Array.from({ length: 25 }, (_, index) =>
      Array.from({ length: index + 1 }, (_, note) => `Folder ${index}/${note}.md`),
    ).flat();
    const colours = folderColours(rels);
    expect(colours.size).toBe(8);
    expect(new Set(colours.values()).size).toBe(8);
    expect([...colours.keys()][0]).toBe('Folder 24');
    expect(colours.has('Folder 16')).toBe(false);
  });

  it('sizes a folder by the notes no group of the vault has claimed', () => {
    const rels = Array.from({ length: 9 }, (_, index) => `Small ${index}/a.md`);
    const claimed = ['Big/a.md', 'Big/b.md', 'Big/c.md'];
    const group = { query: 'x', color: 'red', matches: (rel: string) => rel.startsWith('Big/') };
    expect(folderColours([...rels, ...claimed]).has('Big')).toBe(true);
    expect(folderColours([...rels, ...claimed], [group]).has('Big')).toBe(false);
  });

  it('keeps a colour when an unrelated folder turns up', () => {
    const before = folderColours(['Alpha/a.md', 'Beta/b.md']).get('Alpha');
    expect(folderColours(['Alpha/a.md', 'Beta/b.md', 'Zeta/c.md']).get('Alpha')).toBe(before);
  });

  it('has no colour for notes at the top of the vault', () => {
    expect(folderColours(['a.md']).size).toBe(0);
  });
});

describe('colourer', () => {
  const groups = [
    { query: 'one', color: 'red', matches: (rel: string) => rel.startsWith('Work/') },
    { query: 'two', color: 'blue', matches: (rel: string) => rel.endsWith('b.md') },
  ];

  it('takes the first group a note matches', () => {
    const colourOf = colourer(['Work/b.md'], groups);
    expect(colourOf('Work/b.md')).toBe('red');
    expect(colourOf('Home/b.md')).toBe('blue');
  });

  it('falls back to the folder, then to nothing', () => {
    const colourOf = colourer(['Home/a.md', 'a.md'], groups);
    expect(colourOf('Home/a.md')).toMatch(/^#/);
    expect(colourOf('a.md')).toBeNull();
  });
});

describe('legendOf', () => {
  it('lists the vault’s groups first, then folders without their sorting marks', () => {
    const groups = [{ query: 'tag:#a', color: 'red', matches: () => false }];
    const [group, folder] = legendOf(['``Work/a.md'], groups);
    expect(group).toEqual({ color: 'red', label: 'tag:#a', query: 'tag:#a' });
    expect(folder).toEqual({
      color: expect.stringMatching(/^#/) as string,
      label: 'Work',
      query: 'path:"``Work/"',
    });
  });

  it('gathers what has no colour under one row, which says what it holds', () => {
    const rels = Array.from({ length: 10 }, (_, index) =>
      Array.from({ length: 12 - index }, (_, note) => `F${index}/${note}.md`),
    ).flat();
    const entries = legendOf([...rels, 'top.md'], []);
    expect(entries).toHaveLength(9);
    const other = entries.at(-1);
    expect(other?.label).toBe('Other');
    expect(other?.color).toBe('var(--text-secondary)');
    expect(other?.query).toContain('-path:"F0/"');
    expect(other?.title).toBe('In plain grey: F8, F9, notes at the top of the vault');
    expect(new Set(entries.map(({ color }) => color)).size).toBe(9);
  });

  it('has no such row when every note has a colour, or nothing does', () => {
    expect(legendOf(['Work/a.md'], []).map(({ label }) => label)).toEqual(['Work']);
    expect(legendOf(['a.md'], [])).toEqual([]);
  });
});
