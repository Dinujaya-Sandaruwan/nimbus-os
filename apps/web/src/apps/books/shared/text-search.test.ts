import { describe, expect, it } from 'vitest';

import { findInNodes, foldQuery } from './text-search';

describe('text search', () => {
  const doc = new DOMParser().parseFromString(
    '<!doctype html><body><p>The café was <b>qui</b>et.</p><p>Don’t stop</p><p>end­less night</p></body>',
    'text/html',
  );

  it('folds case and accents', () => {
    expect(findInNodes(doc.body, foldQuery('CAFE'))).toHaveLength(1);
  });

  it('matches across inline markup', () => {
    const hits = findInNodes(doc.body, foldQuery('quiet'));
    expect(hits).toHaveLength(1);
    expect(hits[0]?.range.toString()).toBe('quiet');
  });

  it('matches plain quotes against curly ones and ignores soft hyphens', () => {
    expect(findInNodes(doc.body, foldQuery("don't"))).toHaveLength(1);
    expect(findInNodes(doc.body, foldQuery('endless'))).toHaveLength(1);
  });

  it('does not run words together across paragraphs', () => {
    expect(findInNodes(doc.body, foldQuery('quiet.don'))).toHaveLength(0);
    expect(findInNodes(doc.body, foldQuery('quiet. don'))).toHaveLength(1);
  });

  it('gives surrounding words for a result list', () => {
    const hit = findInNodes(doc.body, foldQuery('was'))[0];
    expect(hit?.before).toContain('café');
    expect(hit?.after).toContain('quiet');
  });

  it('shows context as the book has it, ending on whole words', () => {
    const page = new DOMParser().parseFromString(
      '<body><p>One Two Three Four Five Six Seven CAFÉ Eight Nine Ten Eleven Twelve</p></body>',
      'text/html',
    );
    const hit = findInNodes(page.body, foldQuery('cafe'), 10, 14)[0];
    expect(hit?.match).toBe('CAFÉ');
    expect(hit?.before).toBe('…Six Seven ');
    expect(hit?.after).toBe(' Eight Nine…');
  });
});
