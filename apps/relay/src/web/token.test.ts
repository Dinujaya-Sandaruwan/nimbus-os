import { describe, expect, it } from 'vitest';

import { createTokenIssuer } from './token.js';

describe('web tokens', () => {
  const issuer = createTokenIssuer(Buffer.alloc(32, 7), 1000);

  it('accepts its own tokens until they expire', () => {
    const { token, expires } = issuer.issue(5000);
    expect(expires).toBe(6000);
    expect(issuer.verify(token, 5500)).toBe(true);
    expect(issuer.verify(token, 6001)).toBe(false);
  });

  it('rejects tampered, foreign and malformed tokens', () => {
    const { token } = issuer.issue(5000);
    const [expires, signature] = token.split('.');
    expect(issuer.verify(`${Number(expires) + 1000}.${signature}`, 5000)).toBe(false);
    expect(createTokenIssuer(Buffer.alloc(32, 8)).verify(token, 5000)).toBe(false);
    expect(issuer.verify(null)).toBe(false);
    expect(issuer.verify('nonsense')).toBe(false);
  });
});
