import { describe, expect, it } from 'vitest';

import { applyFormat, fileNameFor, groupLabel, snippetOf, titleOf } from './model';

describe('notes model', () => {
  it('takes the title from the first non-empty line', () => {
    expect(titleOf('\n# Shopping list\n- milk')).toBe('Shopping list');
    expect(titleOf('- [ ] **call** mum')).toBe('call mum');
    expect(titleOf('   \n')).toBe('New Note');
  });

  it('builds a snippet from the following lines', () => {
    expect(snippetOf('# Trip\n\n- [x] passport\n- tickets')).toBe('passport tickets');
  });

  it('makes safe, unique file names', () => {
    expect(fileNameFor('Plans: 2026/27?', [])).toBe('Plans 2026 27.md');
    expect(fileNameFor('Ideas', ['ideas.md', 'Ideas 2.md'])).toBe('Ideas 3.md');
    expect(fileNameFor('...', [])).toBe('New Note.md');
    expect(fileNameFor('x'.repeat(100), [])).toBe(`${'x'.repeat(60)}.md`);
  });

  it('groups by age', () => {
    const now = new Date('2026-09-25T12:00:00').getTime();
    expect(groupLabel(now - 3_600_000, now)).toBe('Today');
    expect(groupLabel(now - 86_400_000, now)).toBe('Yesterday');
    expect(groupLabel(now - 3 * 86_400_000, now)).toBe('Previous 7 Days');
    expect(groupLabel(now - 20 * 86_400_000, now)).toBe('Previous 30 Days');
  });

  it('wraps selections and toggles line prefixes', () => {
    expect(applyFormat('say hi', { start: 4, end: 6 }, 'bold')).toEqual({
      text: 'say **hi**',
      start: 6,
      end: 8,
    });
    expect(applyFormat('a\nbuy milk', { start: 4, end: 4 }, 'checklist').text).toBe(
      'a\n- [ ] buy milk',
    );
    expect(applyFormat('a\n- [ ] buy milk', { start: 9, end: 9 }, 'checklist').text).toBe(
      'a\nbuy milk',
    );
    expect(applyFormat('', { start: 0, end: 0 }, 'italic').text).toBe('_text_');
  });
});
