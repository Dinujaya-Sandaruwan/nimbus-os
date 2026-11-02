import { describe, expect, it } from 'vitest';

import { linkAddress } from './LinkDialog';

describe('linkAddress', () => {
  it('fills in what a link needs', () => {
    expect(linkAddress(' example.com/a ')).toBe('https://example.com/a');
    expect(linkAddress('me@example.com')).toBe('mailto:me@example.com');
  });
  it('leaves complete addresses alone', () => {
    expect(linkAddress('http://a.b')).toBe('http://a.b');
    expect(linkAddress('mailto:x@y.z')).toBe('mailto:x@y.z');
    expect(linkAddress('')).toBe('');
  });
});
