import { describe, expect, it } from 'vitest';

import { checkPassword, hashPassword, legacyHash } from './password';
import { sha512 } from './sha512';

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const SALT = Uint8Array.from({ length: 16 }, (_, i) => i);

describe('sha512', () => {
  it('matches the standard test vectors', () => {
    expect(hex(sha512(new TextEncoder().encode('abc')))).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a' +
        '2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    );
    expect(hex(sha512(new Uint8Array()))).toBe(
      'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce' +
        '47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e',
    );
  });
});

describe('passwords', () => {
  it('hashes the old way to four hex digits', () => {
    expect(legacyHash('password')).toBe('83AF');
    expect(legacyHash('abc')).toBe('CC1A');
  });

  it('hashes with a salted, spun SHA-512 as Excel does', async () => {
    const hash = await hashPassword('secret', { salt: SALT, spinCount: 1000 });
    expect(hash).toEqual({
      algorithm: 'SHA-512',
      hash: 'beRsOEW5hgnfGpC0r+gdvIpkWH0Z1MMQdzvbTFscKwUs/P8cgikVLIjRJliVxPNFIY8IKWPw9fTenrNFQcPUYQ==',
      salt: 'AAECAwQFBgcICQoLDA0ODw==',
      spinCount: 1000,
    });
  });

  it('checks typed passwords against every kind of hash', async () => {
    const made = await hashPassword('secret', { spinCount: 50 });
    expect(await checkPassword('secret', made)).toBe(true);
    expect(await checkPassword('Secret', made)).toBe(false);
    expect(await checkPassword('password', { legacy: '83af' })).toBe(true);
    expect(await checkPassword('anything', undefined)).toBe(true);
    const sha256 = {
      algorithm: 'SHA-256',
      hash: 'A8zoJR1u1ZCr2meR2oUw2kxGqw56RCtiuHjfDh8xJwE=',
      salt: 'AAECAwQFBgcICQoLDA0ODw==',
      spinCount: 10,
    };
    expect(await checkPassword('secret', sha256)).toBe(true);
    expect(await checkPassword('secret', { ...sha256, algorithm: 'MD2' })).toBe(false);
  });
});
