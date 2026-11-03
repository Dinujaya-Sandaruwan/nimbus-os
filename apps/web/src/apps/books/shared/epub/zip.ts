/**
 * A lazy zip reader. A book's files are only inflated when asked for, and
 * the source can be a range reader, so a library scan touches a few kilobytes
 * of each book rather than all of it. Forgiving about what real EPUBs do:
 * junk before the archive, backslashes, odd name encodings and wrong case.
 */
import { inflateSync } from 'fflate';

import { BookError } from '../errors';

import { decodeText } from './encoding';

export interface ZipSource {
  size: number;
  read: (offset: number, length: number) => Promise<Uint8Array>;
}

export function memorySource(bytes: Uint8Array): ZipSource {
  return {
    size: bytes.length,
    read: (offset, length) => Promise.resolve(bytes.subarray(offset, offset + length)),
  };
}

interface Entry {
  name: string;
  method: number;
  encrypted: boolean;
  packedSize: number;
  size: number;
  localOffset: number;
}

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const TAIL = 64 * 1024 + 22;
/** More than any real book's single file; stops zip bombs filling memory. */
const MAX_ENTRY = 512 * 1024 * 1024;

const damaged = (detail: string) =>
  new BookError('damaged', `The file isn't a readable EPUB archive: ${detail}.`);

function decodeName(bytes: Uint8Array): string {
  let name: string;
  try {
    name = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    name = new TextDecoder('windows-1252').decode(bytes);
  }
  return name.replace(/\\/g, '/').replace(/^(\.?\/)+/, '');
}

export class EpubZip {
  private readonly entries = new Map<string, Entry>();
  private readonly folded = new Map<string, string>();

  private constructor(private readonly source: ZipSource) {}

  static async open(source: ZipSource): Promise<EpubZip> {
    const zip = new EpubZip(source);
    await zip.readDirectory();
    return zip;
  }

  private async readDirectory(): Promise<void> {
    const { source } = this;
    if (source.size < 22) throw damaged('it is too short');
    const tailStart = Math.max(0, source.size - TAIL);
    const tail = await source.read(tailStart, source.size - tailStart);
    const view = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
    let end = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (view.getUint32(i, true) === EOCD) {
        end = i;
        break;
      }
    }
    if (end < 0) throw damaged('its table of files is missing');
    const count = view.getUint16(end + 10, true);
    const directorySize = view.getUint32(end + 12, true);
    const directoryOffset = view.getUint32(end + 16, true);
    // Bytes in front of the archive shift every offset it records.
    const endOffset = tailStart + end;
    const shift = Math.max(0, endOffset - directoryOffset - directorySize);
    const directoryAt = directoryOffset + shift;
    if (directoryAt + directorySize > source.size) throw damaged('its table of files is cut off');
    const directory = await source.read(directoryAt, directorySize);
    const dv = new DataView(directory.buffer, directory.byteOffset, directory.byteLength);
    let at = 0;
    for (let n = 0; n < count; n++) {
      if (at + 46 > directory.length || dv.getUint32(at, true) !== CENTRAL) {
        throw damaged('its table of files is corrupt');
      }
      const nameLength = dv.getUint16(at + 28, true);
      const name = decodeName(directory.subarray(at + 46, at + 46 + nameLength));
      const entry: Entry = {
        name,
        method: dv.getUint16(at + 10, true),
        encrypted: (dv.getUint16(at + 8, true) & 1) === 1,
        packedSize: dv.getUint32(at + 20, true),
        size: dv.getUint32(at + 24, true),
        localOffset: dv.getUint32(at + 42, true) + shift,
      };
      at += 46 + nameLength + dv.getUint16(at + 30, true) + dv.getUint16(at + 32, true);
      if (name.endsWith('/')) continue;
      this.entries.set(name, entry);
      this.folded.set(name.toLowerCase(), name);
    }
    if (this.entries.size === 0) throw damaged('it holds no files');
  }

  names(): string[] {
    return [...this.entries.keys()];
  }

  /** The real name of a file, tolerating different letter case. */
  find(name: string): string | null {
    if (this.entries.has(name)) return name;
    return this.folded.get(name.toLowerCase()) ?? null;
  }

  has(name: string): boolean {
    return this.find(name) !== null;
  }

  /** Uncompressed size, or 0 when there is no such file. */
  size(name: string): number {
    const real = this.find(name);
    return real ? (this.entries.get(real)?.size ?? 0) : 0;
  }

  async read(name: string): Promise<Uint8Array> {
    const real = this.find(name);
    const entry = real ? this.entries.get(real) : undefined;
    if (!entry) throw new BookError('damaged', `The book is missing the file “${name}”.`);
    if (entry.encrypted) {
      throw new BookError('password', 'This EPUB archive is protected with a password.');
    }
    if (entry.size > MAX_ENTRY) throw new BookError('too-large', `“${name}” is too large to read.`);
    const local = await this.source.read(entry.localOffset, 30);
    if (local.length < 30) throw damaged(`“${name}” is cut off`);
    const lv = new DataView(local.buffer, local.byteOffset, local.byteLength);
    if (lv.getUint32(0, true) !== LOCAL) throw damaged(`“${name}” is corrupt`);
    const start = entry.localOffset + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
    const packed = await this.source.read(start, entry.packedSize);
    if (packed.length < entry.packedSize) throw damaged(`“${name}” is cut off`);
    if (entry.method === 0) return packed;
    if (entry.method !== 8) throw damaged(`“${name}” uses an unknown compression`);
    try {
      return inflateSync(packed);
    } catch {
      throw damaged(`“${name}” can't be decompressed`);
    }
  }

  async readText(name: string): Promise<string> {
    return decodeText(await this.read(name));
  }
}
