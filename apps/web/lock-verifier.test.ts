import { pbkdf2Sync } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { lockVerifier } from './lock-verifier.ts';

describe('the locked folders verifier', () => {
  it('is nothing when no password is set', () => {
    expect(lockVerifier(undefined)).toBeNull();
    expect(lockVerifier('')).toBeNull();
  });

  it('holds a salted hash and not the password', () => {
    const verifier = lockVerifier('open sesame');
    expect(verifier).not.toBeNull();
    expect(JSON.stringify(verifier)).not.toContain('open sesame');
    expect(verifier?.hash).toBe(
      pbkdf2Sync(
        'open sesame',
        Buffer.from(verifier?.salt ?? '', 'hex'),
        verifier?.iterations ?? 0,
        32,
        'sha256',
      ).toString('hex'),
    );
  });

  it('salts afresh, so that two builds differ', () => {
    expect(lockVerifier('same')?.hash).not.toBe(lockVerifier('same')?.hash);
  });
});
