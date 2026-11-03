import { describe, expect, it } from 'vitest';

import { readableText } from './selection';

describe('readableText', () => {
  const read = (html: string) => {
    const box = document.createElement('div');
    box.innerHTML = html;
    return readableText(box);
  };

  it('treats a line end as a space', () => {
    expect(read('<span>one two</span><br><span>three</span>')).toBe('one two three');
  });

  it('puts a word broken across lines back together', () => {
    expect(read('<span>a har-</span><br><span>bour wall</span>')).toBe('a harbour wall');
  });

  it('keeps a real hyphen', () => {
    expect(read('<span>well-known and sea-</span><br><span>Going</span>')).toBe('well-known and sea- Going');
  });
});
