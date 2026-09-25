/**
 * Short-lived tokens for the web proxy. When the relay only serves
 * certain origins, pages from those origins get a token over a CORS
 * request and include it with every page they load; anyone else cannot
 * use the relay as an open web proxy.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export interface TokenIssuer {
  issue(now?: number): { token: string; expires: number };
  verify(token: string | null, now?: number): boolean;
}

export function createTokenIssuer(
  secret: Buffer = randomBytes(32),
  lifetimeMs = 60 * 60 * 1000,
): TokenIssuer {
  const sign = (expires: number) =>
    createHmac('sha256', secret).update(String(expires)).digest('base64url');
  return {
    issue(now = Date.now()) {
      const expires = now + lifetimeMs;
      return { token: `${expires}.${sign(expires)}`, expires };
    },
    verify(token, now = Date.now()) {
      const match = token ? /^(\d{1,16})\.([\w-]{43})$/.exec(token) : null;
      if (!match) return false;
      const expires = Number(match[1]);
      if (expires < now) return false;
      const expected = Buffer.from(sign(expires));
      const given = Buffer.from(match[2] ?? '');
      return expected.length === given.length && timingSafeEqual(expected, given);
    },
  };
}
