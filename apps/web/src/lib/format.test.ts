import { describe, expect, it } from 'vitest';

import { formatBytes, formatDuration } from './format';

describe('formatBytes', () => {
  it('uses decimal units', () => {
    expect(formatBytes(1)).toBe('1 byte');
    expect(formatBytes(999)).toBe('999 bytes');
    expect(formatBytes(1500)).toBe('1.5 KB');
    expect(formatBytes(268435456)).toBe('268 MB');
  });
});

describe('formatDuration', () => {
  it('picks the two largest units', () => {
    expect(formatDuration(42)).toBe('42 s');
    expect(formatDuration(3 * 3600 + 5 * 60)).toBe('3 h 5 min');
    expect(formatDuration(2 * 86400 + 3600)).toBe('2 d 1 h');
  });
});
