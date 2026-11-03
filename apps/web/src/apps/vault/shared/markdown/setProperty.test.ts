import { describe, expect, it } from 'vitest';

import { parseFrontmatter, type PropertyValue } from './frontmatter';
import { setProperty } from './setProperty';

const note = (yaml: string) => `---\n${yaml}\n---\nbody`;
const valueOf = (source: string, index: number) =>
  parseFrontmatter(source.split('\n'))?.properties[index]?.value;

describe('setProperty', () => {
  it('changes only that property, leaving comments, order and the rest alone', () => {
    const before = note('# about\ntitle: Old\n\nweird:   kept   \ndone: false\n');
    expect(setProperty(before, 0, 'New')).toBe(
      note('# about\ntitle: New\n\nweird:   kept   \ndone: false\n'),
    );
    expect(setProperty(before, 2, 'true')).toBe(
      note('# about\ntitle: Old\n\nweird:   kept   \ndone: true\n'),
    );
  });

  it('keeps a comment after the value', () => {
    expect(setProperty(note('a: 1 # why'), 0, '2')).toBe(note('a: 2 # why'));
  });

  it('clears a value, and fills an empty one', () => {
    expect(setProperty(note('a: 1'), 0, null)).toBe(note('a:'));
    expect(setProperty(note('a:\nb: 1'), 0, 'x')).toBe(note('a: x\nb: 1'));
  });

  it('keeps a quoted value quoted', () => {
    expect(setProperty(note('a: "1"'), 0, '2')).toBe(note('a: "2"'));
    expect(setProperty(note("a: 'x'"), 0, 'y')).toBe(note('a: "y"'));
  });

  it.each([
    'a: b',
    'ends with:',
    'has # hash',
    '#tag',
    '[[Other]]',
    '[not a list]',
    '"quoted"',
    "it's",
    '- dash',
    '* star',
    '{brace}',
    'back\\slash "both"',
    ' spaced ',
  ])('reads back the same after writing %j', (text) => {
    const written = setProperty(note('a: x\nb: 2'), 0, text);
    expect(valueOf(written, 0)).toBe(text);
    expect(valueOf(written, 1)).toBe('2');
  });

  it('writes a line break as a space', () => {
    expect(valueOf(setProperty(note('a: x'), 0, 'one\ntwo'), 0)).toBe('one two');
  });

  it('keeps a list in the form it was written', () => {
    expect(setProperty(note('a: [x, y]'), 0, ['x', 'z'])).toBe(note('a: [x, z]'));
    expect(setProperty(note('a:\n  - x\n  - y\nb: 1'), 0, ['z'])).toBe(note('a:\n  - z\nb: 1'));
    expect(setProperty(note('a:\n- x\n- y'), 0, ['x', 'y', 'z'])).toBe(note('a:\n- x\n- y\n- z'));
  });

  it('turns a single value into a list, and empties one', () => {
    expect(setProperty(note('a: x'), 0, ['x', 'y'])).toBe(note('a:\n  - x\n  - y'));
    expect(setProperty(note('a: [x]'), 0, [])).toBe(note('a: []'));
    expect(valueOf(setProperty(note('a:\n  - x'), 0, []), 0)).toEqual([]);
  });

  it.each<[PropertyValue]>([[['a, b', 'plain', '[[Other]]', '#t', 'c: d']]])(
    'reads a list back the same, either way it is written',
    (items) => {
      expect(valueOf(setProperty(note('a: [x]'), 0, items), 0)).toEqual(items);
      expect(valueOf(setProperty(note('a:\n  - x'), 0, items), 0)).toEqual(items);
    },
  );

  it('leaves alone what it could not write back as it was', () => {
    const map = note('map:\n  a: 1\n  b: 2');
    expect(setProperty(map, 0, 'x')).toBe(map);
    const block = note('text: |\n  line one\n  line two');
    expect(setProperty(block, 0, 'x')).toBe(block);
  });

  it('leaves a note alone when there is no such property', () => {
    expect(setProperty('no frontmatter', 0, 'x')).toBe('no frontmatter');
    expect(setProperty(note('a: 1'), 3, 'x')).toBe(note('a: 1'));
  });

  it('keeps the line endings of the note', () => {
    const windows = '---\r\na: 1\r\nb: 2\r\n---\r\nbody';
    expect(setProperty(windows, 0, '3')).toBe('---\r\na: 3\r\nb: 2\r\n---\r\nbody');
  });
});
