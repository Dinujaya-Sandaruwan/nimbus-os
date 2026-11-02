import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

/**
 * A Word file is a zip of XML parts and media. Parts are read and written
 * whole, so the synchronous calls are enough: documents are small, and
 * pictures, already compressed, are stored as they are.
 */

export type Entries = Record<string, string | Uint8Array>;

const STORED = /\.(png|jpe?g|gif|webp)$/i;

export function zip(entries: Entries): Uint8Array {
  return zipSync(
    Object.fromEntries(
      Object.entries(entries).map(([path, data]) => [
        path,
        [typeof data === 'string' ? strToU8(data) : data, { level: STORED.test(path) ? 0 : 6 }],
      ]),
    ),
  );
}

/** The package's files; throws when the bytes aren't a zip. */
export function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  return unzipSync(bytes);
}

export const text = (bytes: Uint8Array | undefined): string | null =>
  bytes ? strFromU8(bytes) : null;
