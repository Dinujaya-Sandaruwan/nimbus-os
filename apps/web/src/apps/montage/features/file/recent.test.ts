import { describe, expect, it } from 'vitest';

import { MAX_RECENT, withRecent } from './recent';

describe('recent projects', () => {
  it('puts the latest first, once, and keeps only the last few', () => {
    expect(withRecent(['/a', '/b', '/c'], '/b')).toEqual(['/b', '/a', '/c']);
    const many = Array.from({ length: MAX_RECENT }, (_, i) => `/${String(i)}`);
    const next = withRecent(many, '/new');
    expect(next).toHaveLength(MAX_RECENT);
    expect(next[0]).toBe('/new');
    expect(next).not.toContain(`/${String(MAX_RECENT - 1)}`);
  });
});
