import { describe, expect, it } from 'vitest';

import { savedProperties } from './save';

const now = new Date('2026-09-29T08:30:15.250Z');

describe('savedProperties', () => {
  it('records who saved the document last, when, and counts the save', () => {
    const saved = savedProperties(
      { title: 'Plan', creator: 'Ada', created: '2026-01-02T03:04:05Z', revision: 3 },
      'Grace',
      now,
    );
    expect(saved).toEqual({
      title: 'Plan',
      creator: 'Ada',
      created: '2026-01-02T03:04:05Z',
      lastModifiedBy: 'Grace',
      modified: '2026-09-29T08:30:15Z',
      revision: 4,
    });
  });

  it('makes the first saver the author of a document that has none', () => {
    const saved = savedProperties({}, 'Grace', now);
    expect(saved.creator).toBe('Grace');
    expect(saved.created).toBe('2026-09-29T08:30:15Z');
    expect(saved.revision).toBe(1);
  });
});
