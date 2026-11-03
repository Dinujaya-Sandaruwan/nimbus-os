import { pbkdf2Sync, randomBytes } from 'node:crypto';

import { loadEnv } from 'vite';

/** What the desktop needs to check the locked folders' password, without holding the password. */
export interface LockVerifier {
  salt: string;
  iterations: number;
  hash: string;
}

const ITERATIONS = 200_000;
const HASH_BYTES = 32;

export function lockVerifier(
  password: string | undefined,
  salt: Buffer = randomBytes(16),
): LockVerifier | null {
  if (!password) return null;
  const hash = pbkdf2Sync(password.normalize('NFC'), salt, ITERATIONS, HASH_BYTES, 'sha256');
  return { salt: salt.toString('hex'), iterations: ITERATIONS, hash: hash.toString('hex') };
}

/**
 * Reads PEPOL_LOCKED_FOLDERS_PASSWORD from the environment or an env file. It
 * has no VITE_ prefix so that Vite never hands the password itself to the page.
 */
export function lockVerifierFromEnv(dir: string): LockVerifier | null {
  return lockVerifier(loadEnv('', dir, 'PEPOL_').PEPOL_LOCKED_FOLDERS_PASSWORD);
}
