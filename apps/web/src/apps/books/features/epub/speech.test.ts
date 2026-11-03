import { describe, expect, it } from 'vitest';

import { chunkIndexAt, chunksFrom, MAX_CHUNK } from './speech';

function page(html: string) {
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, 'text/html');
  const leaves: Node[] = [];
  const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) leaves.push(node);
  return { doc, leaves };
}

describe('chunksFrom', () => {
  it('breaks text into sentences with ranges', () => {
    const { doc, leaves } = page('<p>One here. Two there! Three?</p><p>Next node</p>');
    const chunks = chunksFrom(leaves, 0, 0, doc);
    expect(chunks.map((c) => c.text)).toEqual(['One here.', 'Two there!', 'Three?', 'Next node']);
    expect(chunks[1]?.range.toString()).toBe('Two there!');
  });

  it('starts part way through a node', () => {
    const { doc, leaves } = page('<p>One here. Two there! Three?</p>');
    expect(chunksFrom(leaves, 0, 10, doc)[0]?.text).toBe('Two there!');
  });

  it('keeps a sentence whole across inline markup', () => {
    const { doc, leaves } = page('<p>The <em>very old</em> ship <a href="#x">sailed</a> home. It rained.</p>');
    const chunks = chunksFrom(leaves, 0, 0, doc);
    expect(chunks.map((c) => c.text)).toEqual(['The very old ship sailed home.', 'It rained.']);
    expect(chunks[0]?.range.toString()).toBe('The very old ship sailed home.');
  });

  it('marks the end of each block', () => {
    const { doc, leaves } = page('<h2>A title</h2><p>One here. Two here.</p>');
    expect(chunksFrom(leaves, 0, 0, doc).map((c) => c.endsBlock)).toEqual([true, false, true]);
  });

  it('does not end a sentence at an abbreviation, an initial or before lower case', () => {
    const { doc, leaves } = page('<p>Dr. Lane met J. Moss at No. 4 and said "go." she left. Then rain.</p>');
    expect(chunksFrom(leaves, 0, 0, doc).map((c) => c.text)).toEqual([
      'Dr. Lane met J. Moss at No. 4 and said "go." she left.',
      'Then rain.',
    ]);
  });

  it('does not treat a line break in the source as the end of a sentence', () => {
    const { doc, leaves } = page('<p>A sentence wrapped\n   over two lines.</p>');
    expect(chunksFrom(leaves, 0, 0, doc).map((c) => c.text)).toEqual(['A sentence wrapped over two lines.']);
  });

  it('skips footnote marks and lines with nothing to say', () => {
    const { doc, leaves } = page('<p>A fact<sup><a href="#n1">12</a></sup> stands.</p><p>* * *</p><p>After.</p>');
    expect(chunksFrom(leaves, 0, 0, doc).map((c) => c.text)).toEqual(['A fact stands.', 'After.']);
  });

  it('splits very long sentences at clauses or between words, never inside one', () => {
    const { doc, leaves } = page(`<p>${'word '.repeat(70)}, ${'other '.repeat(120)}</p>`);
    const chunks = chunksFrom(leaves, 0, 0, doc);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.text.length <= MAX_CHUNK)).toBe(true);
    expect(chunks.every((c) => /^(word|other|,)/.test(c.text) && /(word|other|,)$/.test(c.text))).toBe(true);
  });
});

describe('chunkIndexAt', () => {
  const { doc, leaves } = page('<p>One here. Two there!</p><p>Three now.</p>');
  const chunks = chunksFrom(leaves, 0, 0, doc);

  it('finds the sentence starting at a point', () => {
    expect(chunkIndexAt(chunks, leaves[0] ?? null, 0)).toBe(0);
    expect(chunkIndexAt(chunks, leaves[0] ?? null, 10)).toBe(1);
  });

  it('moves on to the next sentence from the middle of one', () => {
    expect(chunkIndexAt(chunks, leaves[0] ?? null, 3)).toBe(1);
    expect(chunkIndexAt(chunks, leaves[0] ?? null, 12)).toBe(2);
  });

  it('settles for the last sentence past the end, and the first with no point', () => {
    expect(chunkIndexAt(chunks, leaves[1] ?? null, 9)).toBe(2);
    expect(chunkIndexAt(chunks, null, 0)).toBe(0);
  });
});
