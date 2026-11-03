import { describe, expect, it } from 'vitest';

import { verifyPassword } from './verify';

/** Made the way lock-verifier.ts makes it, with Node's own crypto. */
const verifier = {
  salt: '00112233445566778899aabbccddeeff',
  iterations: 1000,
  hash: '4c5805526868c915a4cba43d75ec6b0a07152bb7b9ca30501c96ea0f91886829',
};

describe('checking the password', () => {
  it('accepts the password the build hashed', async () => {
    await expect(verifyPassword('correct horse', verifier)).resolves.toBe(true);
  });

  it('turns away anything else', async () => {
    await expect(verifyPassword('correct hors', verifier)).resolves.toBe(false);
    await expect(verifyPassword('', verifier)).resolves.toBe(false);
  });
});
