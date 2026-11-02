import { describe, expect, it } from 'vitest';

import { mailto, normalizeAddress, parseMailto } from './linkAddress';

describe('normalizeAddress', () => {
  it('adds the scheme Word assumes, and leaves paths alone', () => {
    expect(normalizeAddress(' www.example.com ')).toBe('http://www.example.com');
    expect(normalizeAddress('example.org/page')).toBe('http://example.org/page');
    expect(normalizeAddress('me@example.com')).toBe('mailto:me@example.com');
    expect(normalizeAddress('https://x.test')).toBe('https://x.test');
    expect(normalizeAddress('/home/user/notes.txt')).toBe('/home/user/notes.txt');
    expect(normalizeAddress('notes')).toBe('notes');
  });

  it('writes and reads e-mail links with a subject', () => {
    const href = mailto('me@example.com', 'Hi there');
    expect(href).toBe('mailto:me@example.com?subject=Hi%20there');
    expect(parseMailto(href)).toEqual({ address: 'me@example.com', subject: 'Hi there' });
  });
});
