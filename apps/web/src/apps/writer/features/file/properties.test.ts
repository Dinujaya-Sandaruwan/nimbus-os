import { describe, expect, it } from 'vitest';

import { withProperty } from './properties';

describe('withProperty', () => {
  it('sets a property, trimmed, and keeps the rest', () => {
    expect(withProperty({ creator: 'Ann', revision: 3 }, 'title', '  Plans ')).toEqual({
      creator: 'Ann',
      revision: 3,
      title: 'Plans',
    });
  });

  it('removes a property set blank', () => {
    expect(withProperty({ title: 'Plans', subject: 'Q3' }, 'title', '   ')).toEqual({
      subject: 'Q3',
    });
  });
});
