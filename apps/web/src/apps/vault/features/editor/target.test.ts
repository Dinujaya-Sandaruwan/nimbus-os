import { Text } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import { isHeadingLine, targetLine } from './target';

const doc = Text.of(['# First', 'text ^mark', '```', '# Not this', '```', '## Second *one* ##', 'end']);

describe('isHeadingLine', () => {
  it('knows a heading from anything else', () => {
    expect(isHeadingLine('## Second')).toBe(true);
    expect(isHeadingLine('#tag')).toBe(false);
    expect(isHeadingLine('text')).toBe(false);
  });
});

describe('targetLine', () => {
  it('goes to a line, kept inside the note', () => {
    expect(targetLine(doc, { line: 3 })).toBe(3);
    expect(targetLine(doc, { line: 99 })).toBe(6);
  });

  it('finds a heading however the link spells it', () => {
    expect(targetLine(doc, { heading: 'first' })).toBe(0);
    expect(targetLine(doc, { heading: 'Second one' })).toBe(5);
  });

  it('skips what only looks like a heading, in code', () => {
    expect(targetLine(doc, { heading: 'Not this' })).toBeNull();
  });

  it('finds a block by its marker', () => {
    expect(targetLine(doc, { block: 'mark' })).toBe(1);
    expect(targetLine(doc, { block: 'gone' })).toBeNull();
  });

  it('has nothing to do without a place', () => {
    expect(targetLine(doc, {})).toBeNull();
  });
});
