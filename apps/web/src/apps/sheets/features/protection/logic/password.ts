import type { PasswordHash } from '../../../shared/model/protection';

import { sha512 } from './sha512';

/**
 * Passwords as Excel keeps them in `.xlsx`: never the password, but a
 * hash of it. Excel 2013 and later hash with SHA-512, a random 16-byte
 * salt and 100,000 spins; older files carry a 16-bit hash in `password`
 * attributes, which Sheets still checks against.
 */

/** Excel's spin count for new passwords. */
export const SPIN_COUNT = 100_000;

/** How many spins run between yields, so a spinner keeps turning while a hash works. */
const SLICE = 10_000;

/** A password's characters as Excel hashes them: UTF-16, little-endian. */
function utf16le(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length * 2);
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[i * 2] = code & 0xff;
    bytes[i * 2 + 1] = code >> 8;
  }
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

const join = (a: Uint8Array, b: Uint8Array) => {
  const out = new Uint8Array(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};

const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Web Crypto's names for the algorithms `.xlsx` files name. */
const SUBTLE: Record<string, string> = {
  'SHA-1': 'SHA-1',
  'SHA-256': 'SHA-256',
  'SHA-384': 'SHA-384',
};

/**
 * ECMA-376's password hash: the hash of salt and password, then that
 * hash with each iteration's number (32-bit, little-endian) appended,
 * `spinCount` times over. Null for an algorithm Sheets doesn't know.
 */
async function spun(
  algorithm: string,
  password: string,
  salt: Uint8Array,
  spinCount: number,
): Promise<Uint8Array | null> {
  const subtle = SUBTLE[algorithm.toUpperCase()];
  if (algorithm.toUpperCase() !== 'SHA-512' && !subtle) return null;
  const digest = async (data: Uint8Array) =>
    subtle
      ? new Uint8Array(await crypto.subtle.digest(subtle, data as Uint8Array<ArrayBuffer>))
      : sha512(data);
  let hash = await digest(join(salt, utf16le(password)));
  const buffer = new Uint8Array(hash.length + 4);
  const view = new DataView(buffer.buffer);
  for (let i = 0; i < spinCount; i++) {
    if (i > 0 && i % SLICE === 0) await yieldToBrowser();
    buffer.set(hash);
    view.setUint32(hash.length, i, true);
    hash = await digest(buffer);
  }
  return hash;
}

/** Excel's old 16-bit password hash, as four hex digits (`password` gives `83AF`). */
export function legacyHash(password: string): string {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const shifted = password.charCodeAt(i) << (i + 1);
    hash ^= (shifted & 0x7fff) | ((shifted >> 15) & 0x7fff);
  }
  hash ^= password.length ^ 0xce4b;
  return hash.toString(16).toUpperCase().padStart(4, '0');
}

/** Hashes a new password as Excel does: SHA-512, a random salt and 100,000 spins. */
export async function hashPassword(
  password: string,
  options: { salt?: Uint8Array; spinCount?: number } = {},
): Promise<PasswordHash> {
  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const spinCount = options.spinCount ?? SPIN_COUNT;
  const hash = await spun('SHA-512', password, salt, spinCount);
  if (!hash) throw new Error('SHA-512 is always available');
  return { algorithm: 'SHA-512', hash: toBase64(hash), salt: toBase64(salt), spinCount };
}

/** Whether `password` is the one `hash` was made from; any password opens what has none. */
export async function checkPassword(
  password: string,
  hash: PasswordHash | undefined,
): Promise<boolean> {
  if (!hash) return true;
  if ('legacy' in hash) return legacyHash(password) === hash.legacy.toUpperCase().padStart(4, '0');
  const salt = fromBase64(hash.salt);
  if (!salt) return false;
  const made = await spun(hash.algorithm, password, salt, hash.spinCount);
  return made !== null && toBase64(made) === hash.hash;
}
