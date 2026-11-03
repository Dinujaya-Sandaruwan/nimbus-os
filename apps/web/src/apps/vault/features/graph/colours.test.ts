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
    const rels = Array.from({ length: 10 }, (_, index) => `Folder ${index}/a.md`);
    expect(new Set(folderColours(rels).values()).size).toBe(10);
  });

  it('still gives every folder a colour once they run out', () => {
    const rels = Array.from({ length: 25 }, (_, index) => `Folder ${index}/a.md`);
    const colours = folderColours(rels);
    expect(colours.size).toBe(25);
    expect([...colours.values()].every(Boolean)).toBe(true);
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
    expect(legendOf(['``Work/a.md', 'b.md'], groups)).toEqual([
      { color: 'red', label: 'tag:#a', query: 'tag:#a' },
      { color: expect.stringMatching(/^#/) as string, label: 'Work', query: 'path:"``Work/"' },
    ]);
  });
});
