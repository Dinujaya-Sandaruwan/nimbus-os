import { describe, expect, it } from 'vitest';

import { stillName } from './paths';

describe('export paths', () => {
  it('names a still after the sequence and its timecode', () => {
    expect(stillName('My Cut', '00:00:01:15', 'png')).toBe('My Cut 00-00-01-15.png');
    expect(stillName('A/B', '00;01;00;02', 'jpg')).toBe('A-B 00-01-00-02.jpg');
  });
});
