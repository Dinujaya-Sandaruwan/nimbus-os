import { describe, expect, it } from 'vitest';

import { stillName, withExtension } from './paths';

describe('export paths', () => {
  it('gives the file the format’s extension', () => {
    expect(withExtension('/home/u/Videos/Cut', 'mp4')).toBe('/home/u/Videos/Cut.mp4');
    expect(withExtension('/home/u/Videos/Cut.mov', 'mp4')).toBe('/home/u/Videos/Cut.mp4');
    expect(withExtension('/home/u/Videos/Cut.mp4', 'mp4')).toBe('/home/u/Videos/Cut.mp4');
    expect(withExtension('/home/u/my.videos/.hidden', 'wav')).toBe('/home/u/my.videos/.hidden.wav');
  });

  it('names a still after the sequence and its timecode', () => {
    expect(stillName('My Cut', '00:00:01:15', 'png')).toBe('My Cut 00-00-01-15.png');
    expect(stillName('A/B', '00;01;00;02', 'jpg')).toBe('A-B 00-01-00-02.jpg');
  });
});
