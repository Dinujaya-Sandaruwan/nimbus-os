import { describe, expect, it } from 'vitest';

import { chunksFrom } from './speech';

describe('chunksFrom', () => {
  const doc = new DOMParser().parseFromString(
    '<!doctype html><body><p>One here. Two there! Three?</p><p>Next node</p></body>',
    'text/html',
  );
  const leaves = [...doc.querySelectorAll('p')].map((p) => p.firstChild as Node);

  it('breaks text into sentences with ranges', () => {
    const chunks = chunksFrom(leaves, 0, 0, doc);
    expect(chunks.map((c) => c.text)).toEqual(['One here.', 'Two there!', 'Three?', 'Next node']);
    expect(chunks[1]?.range.toString().trim()).toBe('Two there!');
  });

  it('starts part way through a node', () => {
    expect(chunksFrom(leaves, 0, 10, doc)[0]?.text).toBe('Two there!');
  });

  it('splits very long sentences', () => {
    const long = new DOMParser().parseFromString(
      `<!doctype html><body><p>${'word '.repeat(200)}</p></body>`,
      'text/html',
    );
    const chunks = chunksFrom([long.querySelector('p')?.firstChild as Node], 0, 0, long);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every((c) => c.text.length <= 240)).toBe(true);
  });
});
