import { describe, expect, it } from 'vitest';

import { NO_FACTS, type NoteFacts } from '../../shared/markdown/facts';
import type { VaultFile } from '../../shared/types';

import { canCreate, createIsExpected, rankNotes } from './rank';

const file = (rel: string, mtime = 0): VaultFile => ({
  rel,
  name: rel.slice(rel.lastIndexOf('/') + 1),
  id: 1,
  size: 1,
  mtime,
  isNote: rel.endsWith('.md'),
});

const FILES = [
  file('Plan.md', 1),
  file('Work/Weekly Plan.md', 3),
  file('Work/Unrelated.md', 2),
  file('Attachments/plan.png', 9),
];
const NO_ALIASES = new Map<string, NoteFacts>();

describe('rankNotes', () => {
  it('offers recent notes, then new ones, for no query, and only notes', () => {
    const ranked = rankNotes('', FILES, NO_ALIASES, ['Plan.md']);
    expect(ranked.map((note) => note.rel)).toEqual([
      'Plan.md',
      'Work/Weekly Plan.md',
      'Work/Unrelated.md',
    ]);
  });

  it('puts the closest name first, and says which letters matched', () => {
    const ranked = rankNotes('plan', FILES, NO_ALIASES, []);
    expect(ranked[0]?.rel).toBe('Plan.md');
    expect(ranked[0]?.positions).toEqual([0, 1, 2, 3]);
    expect(ranked.map((note) => note.rel)).not.toContain('Attachments/plan.png');
  });

  it('finds a note by an alias, and says that was how', () => {
    const facts = new Map([['Work/Unrelated.md', { ...NO_FACTS, aliases: ['Zebra'] }]]);
    const ranked = rankNotes('zebra', FILES, facts, []);
    expect(ranked).toHaveLength(1);
    expect(ranked[0]).toMatchObject({ rel: 'Work/Unrelated.md', alias: 'Zebra' });
  });

  it('finds a note by the folder it is in', () => {
    expect(rankNotes('work unre', FILES, NO_ALIASES, [])[0]?.rel).toBe('Work/Unrelated.md');
  });

  it('nudges a recent note up among equals', () => {
    const many = [file('A plan.md'), file('B plan.md')];
    expect(rankNotes('plan', many, NO_ALIASES, ['B plan.md'])[0]?.rel).toBe('B plan.md');
  });
});

describe('words in any order', () => {
  const words = (query: string) =>
    rankNotes(query, [file('Work/Project plan.md'), file('Other.md')], new Map(), []).map(
      (note) => note.title,
    );

  it('finds a note with the words the other way round', () => {
    expect(words('plan project')).toEqual(['Project plan']);
  });

  it('counts a folder’s name as one of the words', () => {
    expect(words('plan work')).toEqual(['Project plan']);
  });
});

describe('createIsExpected', () => {
  it('is so when nothing shares a word with what was typed', () => {
    expect(createIsExpected('Garden diary', FILES)).toBe(true);
  });

  it('isn’t when a note does, as that’s probably what was meant', () => {
    expect(createIsExpected('budget plan', FILES)).toBe(false);
  });

  it('doesn’t count small words, or files that aren’t notes', () => {
    expect(createIsExpected('an unrelated', [file('An other.md')])).toBe(true);
    expect(createIsExpected('photo', [file('photo.png')])).toBe(true);
  });
});

describe('canCreate', () => {
  it('offers a name not taken', () => {
    const ranked = rankNotes('Plan', FILES, NO_ALIASES, []);
    expect(canCreate('Plan', ranked)).toBe(false);
    expect(canCreate('plan', ranked)).toBe(false);
    expect(canCreate('Plan B', ranked)).toBe(true);
    expect(canCreate('  ', ranked)).toBe(false);
    expect(canCreate('no:colon', ranked)).toBe(false);
  });
});
