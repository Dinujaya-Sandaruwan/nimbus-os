import { describe, expect, it } from 'vitest';

import { galleryRule } from './menuActions';

describe('galleryRule', () => {
  it('makes data bars, colour scales and icon sets straight from the galleries', () => {
    expect(galleryRule({ kind: 'dataBar', color: '#638EC6', gradient: false }, [])).toMatchObject({
      type: 'dataBar',
      dataBar: { color: '#638EC6', gradient: false, border: false },
    });
    const scale = galleryRule(
      { kind: 'colorScale', colors: ['#F8696B', '#FFEB84', '#63BE7B'] },
      [],
    );
    expect(
      scale?.type === 'colorScale' && scale.colorScale.stops.map((stop) => stop.color),
    ).toEqual(['#F8696B', '#FFEB84', '#63BE7B']);
    expect(galleryRule({ kind: 'iconSet', set: '5Quarters' }, [])).toMatchObject({
      iconSet: { name: '5Quarters' },
    });
    expect(galleryRule({ kind: 'manage' }, [])).toBeUndefined();
  });
});
