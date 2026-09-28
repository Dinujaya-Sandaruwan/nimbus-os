import { describe, expect, it } from 'vitest';

import { withExtension } from './paths';

describe('export paths', () => {
  it('gives the file the format’s extension', () => {
    expect(withExtension('/home/u/Videos/Cut', 'mp4')).toBe('/home/u/Videos/Cut.mp4');
    expect(withExtension('/home/u/Videos/Cut.mov', 'mp4')).toBe('/home/u/Videos/Cut.mp4');
    expect(withExtension('/home/u/Videos/Cut.mp4', 'mp4')).toBe('/home/u/Videos/Cut.mp4');
    expect(withExtension('/home/u/my.videos/.hidden', 'wav')).toBe('/home/u/my.videos/.hidden.wav');
  });
});
