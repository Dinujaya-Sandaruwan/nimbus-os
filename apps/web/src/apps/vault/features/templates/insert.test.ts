import { describe, expect, it } from 'vitest';

import { applyChanges, templateChanges } from './insert';

const put = (note: string, at: number, rendered: string, ownLine = false) =>
  applyChanges(note, templateChanges(note, { from: at, to: at }, rendered, { ownLine }));

describe('templateChanges', () => {
  it('goes in at the caret, over anything selected', () => {
    expect(put('ab', 1, 'X')).toBe('aXb');
    const note = 'one two three';
    expect(applyChanges(note, templateChanges(note, { from: 4, to: 7 }, 'X'))).toBe('one X three');
  });

  it('gives a note with no properties the template’s, at the very top', () => {
    expect(put('body', 4, '---\nkind: log\n---\nmore\n')).toBe('---\nkind: log\n---\nbodymore\n');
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
    expect(put('---\nkind: mine\n---\nbody', 5, 'X')).toBe('---\nkind: mine\n---\nXbody');
  });

  it('can start on a line of its own, for when there’s no caret to go by', () => {
    expect(put('body', 4, 'X', true)).toBe('body\nX');
    expect(put('body\n', 5, 'X', true)).toBe('body\nX');
    expect(put('', 0, 'X', true)).toBe('X');
  });
});
