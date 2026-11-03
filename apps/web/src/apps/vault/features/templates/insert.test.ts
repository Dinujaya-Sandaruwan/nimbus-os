import { describe, expect, it } from 'vitest';

import { applyChanges, templateChanges } from './insert';

const put = (note: string, at: number, rendered: string) =>
  applyChanges(note, templateChanges(note, { from: at, to: at }, rendered));

describe('templateChanges', () => {
  it('takes a line of its own after the one the caret is on, leaving that whole', () => {
    expect(put('ab', 1, 'X')).toBe('ab\nX');
    expect(put('ab', 2, 'X')).toBe('ab\nX');
    expect(put('ab\ncd', 1, 'X')).toBe('ab\nX\ncd');
    expect(put('ab\ncd', 2, 'X')).toBe('ab\nX\ncd');
  });

  it('goes straight in on an empty line, and pushes down a line it starts', () => {
    expect(put('', 0, 'X')).toBe('X');
    expect(put('ab\n', 3, 'X')).toBe('ab\nX');
    expect(put('ab\n\ncd', 3, 'X')).toBe('ab\nX\ncd');
    expect(put('ab\ncd', 3, 'X')).toBe('ab\nX\ncd');
    expect(put('ab', 0, 'X')).toBe('X\nab');
    expect(put('ab', 0, 'X\n')).toBe('X\nab');
  });

  it('replaces what’s selected, on lines of its own', () => {
    const note = 'one two three';
    expect(applyChanges(note, templateChanges(note, { from: 4, to: 7 }, 'X'))).toBe(
      'one \nX\n three',
    );
    expect(applyChanges(note, templateChanges(note, { from: 0, to: 13 }, 'X'))).toBe('X');
  });

  it('follows a code block the caret is in, rather than going in the code', () => {
    const note = 'a\n```\nconst b = 1;\n```\nc';
    const code = { from: 2, to: 21, closed: true };
    const placed = (from: number, to = from) =>
      applyChanges(note, templateChanges(note, { from, to, code }, '# X'));
    expect(placed(12)).toBe('a\n```\nconst b = 1;\n```\n# X\nc');
    // Nor is anything lost to a selection that's partly code.
    expect(placed(0, 12)).toBe('a\n```\nconst b = 1;\n```\n# X\nc');
  });

  it('comes before a code block that never closes, as everything after it is code', () => {
    const note = 'a\n```\nconst b = 1;';
    const code = { from: 2, to: note.length, closed: false };
    expect(applyChanges(note, templateChanges(note, { from: 12, to: 12, code }, '# X'))).toBe(
      'a\n# X\n```\nconst b = 1;',
    );
  });

  it('says where the caret should end up: after the template, not what follows it', () => {
    expect(templateChanges('ab\ncd', { from: 3, to: 3 }, 'X')).toEqual([
      { from: 3, to: 3, insert: 'X\n', tail: 1 },
    ]);
    expect(templateChanges('ab', { from: 1, to: 1 }, 'X')).toEqual([
      { from: 2, to: 2, insert: '\nX', tail: 0 },
    ]);
  });

  it('gives a note with no properties the template’s, at the very top', () => {
    expect(put('body', 4, '---\nkind: log\n---\nmore\n')).toBe('---\nkind: log\n---\nbody\nmore\n');
    expect(put('', 0, '---\nkind: log\n---\nmore')).toBe('---\nkind: log\n---\nmore');
  });

  it('adds only the properties a note hasn’t got, whole', () => {
    const note = '---\nkind: mine\n---\nbody';
    const template = '---\nkind: log\ntags:\n  - a\n  - b\n---\n';
    expect(put(note, note.length, template)).toBe(
      '---\nkind: mine\ntags:\n  - a\n  - b\n---\nbody',
    );
  });

  it('adds nothing when the note has them all', () => {
    const note = '---\nkind: mine\n---\nbody';
    expect(templateChanges(note, { from: 0, to: 0 }, '---\nkind: log\n---\n')).toEqual([]);
  });

  it('fills a note whose properties are empty', () => {
    expect(put('---\n---\nbody', 8, '---\nkind: log\n---\n')).toBe('---\nkind: log\n---\nbody');
  });

  it('won’t put text among the properties', () => {
    expect(put('---\nkind: mine\n---\nbody', 5, 'X')).toBe('---\nkind: mine\n---\nX\nbody');
  });
});
