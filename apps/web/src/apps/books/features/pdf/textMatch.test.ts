import { describe, expect, it } from 'vitest';

import { findInPage, pageExcerpt, runRect, type PageMetrics, type TextRun } from './textMatch';

/** A 100 by 200 page with its origin at the bottom left, as PDFs have it. */
const page: PageMetrics = { transform: [1, 0, 0, -1, 0, 200], width: 100, height: 200 };

const run = (str: string, x: number, y: number, extra: Partial<TextRun> = {}): TextRun => ({
  str,
  transform: [10, 0, 0, 10, x, y],
  width: str.length * 5,
  ...extra,
});

describe('findInPage', () => {
  it('finds words in any case and accent', () => {
    const hits = findInPage([run('The CAFÉ was quiet', 0, 100)], 'cafe', page);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.match).toBe('CAFÉ');
  });

  it('places a match on the page', () => {
    const [hit] = findInPage([run('abcdefghij', 10, 100)], 'cde', page);
    const rect = hit?.rects[0];
    expect(rect?.[0]).toBeCloseTo((10 + 2 * 5) / 100);
    expect(rect?.[2]).toBeCloseTo((3 * 5) / 100);
    // The top of the type is 10 above the baseline, which sits at 100 from the top.
    expect(rect?.[1]).toBeCloseTo(90 / 200);
    expect(rect?.[3]).toBeCloseTo(12 / 200);
  });

  it('matches across a line end as a space', () => {
    const hits = findInPage(
      [run('the quick', 0, 100, { hasEOL: true }), run('brown fox', 0, 88)],
      'quick brown',
      page,
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]?.rects).toHaveLength(2);
  });

  it('reads a word broken at a line end as whole', () => {
    const hits = findInPage(
      [run('a har-', 0, 100, { hasEOL: true }), run('bour wall', 0, 88)],
      'harbour',
      page,
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]?.rects).toHaveLength(2);
  });

  it('keeps a hyphen before a capital, which starts a new thought', () => {
    const hits = findInPage([run('well-', 0, 100, { hasEOL: true }), run('Known', 0, 88)], 'well- known', page);
    expect(hits).toHaveLength(1);
  });

  it('gives surrounding words and finds each match', () => {
    const hits = findInPage([run('one two one', 0, 100)], 'one', page);
    expect(hits).toHaveLength(2);
    expect(hits[1]?.before).toBe('one two ');
    expect(hits[0]?.after).toBe(' two one');
  });

  it('finds nothing for an empty query', () => {
    expect(findInPage([run('text', 0, 0)], '  ', page)).toEqual([]);
  });
});

describe('runRect', () => {
  it('follows a run turned on its side', () => {
    const sideways: TextRun = { str: 'abcd', transform: [0, 10, -10, 0, 50, 100], width: 40 };
    const [x, y, w, h] = runRect(sideways, 0, 4, page);
    // It runs up the page, 40 long, from 100 above the foot.
    expect(h * 200).toBeCloseTo(40);
    expect(y * 200).toBeCloseTo(60);
    expect(w * 100).toBeCloseTo(12);
    expect(x).toBeGreaterThan(0);
  });
});

describe('pageExcerpt', () => {
  it('cuts at a whole word', () => {
    const text = pageExcerpt([run('alpha beta gamma delta', 0, 0)], 12);
    expect(text).toBe('alpha beta…');
  });
});
