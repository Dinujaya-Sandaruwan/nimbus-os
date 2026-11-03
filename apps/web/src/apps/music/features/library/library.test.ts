import { describe, expect, it } from 'vitest';

import { currentTag, titleFromName } from './library';

describe('currentTag', () => {
  it('shows sample songs made before the rename under the new name', () => {
    expect(currentTag('Nimbus Sessions')).toBe('Pepol Sessions');
    expect(currentTag('Nimbus Ensemble')).toBe('Pepol Ensemble');
  });

  it('leaves everything else alone', () => {
    expect(currentTag('Nimbus')).toBe('Nimbus');
    expect(currentTag(undefined)).toBeUndefined();
  });
});

describe('titleFromName', () => {
  it('drops track numbers and extensions', () => {
    expect(titleFromName('01 - Night Drive.mp3')).toBe('Night Drive');
    expect(titleFromName('03 Tidal.wav')).toBe('Tidal');
    expect(titleFromName('1979.mp3')).toBe('1979');
    expect(titleFromName('2 Become 1.flac')).toBe('2 Become 1');
    expect(titleFromName('7. Seven.ogg')).toBe('Seven');
  });
});
