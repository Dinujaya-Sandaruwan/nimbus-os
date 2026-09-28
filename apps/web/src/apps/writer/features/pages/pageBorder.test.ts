import { describe, expect, it } from 'vitest';

import { pageBorderStyle } from './pageBorder';

describe('page borders', () => {
  it('draws nothing for a page with no border', () => {
    expect(pageBorderStyle(undefined)).toBeNull();
    const none = { style: 'none', width: 0, color: 'auto', space: 0 } as const;
    expect(pageBorderStyle({ top: none })).toBeNull();
  });

  it('draws each side its space in from the edge', () => {
    const line = { style: 'double', width: 0.5, color: '#FF0000', space: 12 } as const;
    expect(pageBorderStyle({ top: line, bottom: { ...line, style: 'single', space: 30 } })).toEqual(
      {
        top: '12pt',
        right: '24pt',
        bottom: '30pt',
        left: '24pt',
        borderTop: '2.25pt double #ff0000',
        borderBottom: '0.5pt solid #ff0000',
      },
    );
  });
});
