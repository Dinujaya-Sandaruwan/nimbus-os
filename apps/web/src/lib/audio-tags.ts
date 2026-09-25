/**
 * Reads song information from the audio files people are likely to have:
 * ID3 tags (v1 and v2.2–2.4) and MPEG frame headers in MP3s, RIFF INFO in
 * WAVs, and Vorbis comments in FLAC and Ogg (Vorbis and Opus) files.
 *
 * Only the start of the file (`head`) and, optionally, its last few
 * kilobytes (`tail`) are needed, so large files never have to be loaded
 * whole. Anything that cannot be parsed is simply left out.
 */

export interface Picture {
  mime: string;
  data: Uint8Array;
}

export interface AudioTags {
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  track?: number;
  year?: number;
  genre?: string;
  picture?: Picture;
  /** Length in seconds, when the file says (or it can be estimated). */
  duration?: number;
}

export interface AudioSource {
  head: Uint8Array;
  /** The last bytes of the file, for ID3v1 tags and Ogg durations. */
  tail?: Uint8Array;
  size: number;
}

/** Enough of the start of a file for most tags; see `wantedHeadSize`. */
export const HEAD_SIZE = 256 * 1024;
export const TAIL_SIZE = 64 * 1024;

/**
 * How much of the file's start the tags need, when `head` shows that it
 * is more than was read (ID3 tags with large artwork, say).
 */
export function wantedHeadSize(head: Uint8Array): number {
  if (isId3(head, 0)) return 10 + synchsafe(head, 6) + 4096;
  return head.length;
}

export function readTags({ head, tail, size }: AudioSource): AudioTags {
  const ascii = latin1(head.subarray(0, 4));
  if (ascii === 'fLaC') return readFlac(head, size);
  if (ascii === 'OggS') return readOgg(head, tail);
  if (ascii === 'RIFF' && latin1(head.subarray(8, 12)) === 'WAVE') return readWav(head);
  return readMp3(head, tail, size);
}

/* ------------------------------------------------------------ helpers */

/** The tags stored as text, and those stored as numbers. */
type TagKey = 'title' | 'artist' | 'album' | 'albumArtist' | 'genre' | 'track' | 'year';

const decoders = new Map<string, TextDecoder>();
function decode(bytes: Uint8Array, encoding: string): string {
  let decoder = decoders.get(encoding);
  if (!decoder) {
    decoder = new TextDecoder(encoding);
    decoders.set(encoding, decoder);
  }
  return decoder.decode(bytes);
}

function latin1(bytes: Uint8Array): string {
  return decode(bytes, 'latin1');
}

function u32be(b: Uint8Array, at: number): number {
  return (
    ((b[at] ?? 0) * 0x1000000 +
      (((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0))) >>>
    0
  );
}

function u32le(b: Uint8Array, at: number): number {
  return (
    ((b[at + 3] ?? 0) * 0x1000000 +
      (((b[at + 2] ?? 0) << 16) | ((b[at + 1] ?? 0) << 8) | (b[at] ?? 0))) >>>
    0
  );
}

function u24be(b: Uint8Array, at: number): number {
  return ((b[at] ?? 0) << 16) | ((b[at + 1] ?? 0) << 8) | (b[at + 2] ?? 0);
}

function u16le(b: Uint8Array, at: number): number {
  return (b[at] ?? 0) | ((b[at + 1] ?? 0) << 8);
}

function synchsafe(b: Uint8Array, at: number): number {
  return (
    (((b[at] ?? 0) & 0x7f) << 21) |
    (((b[at + 1] ?? 0) & 0x7f) << 14) |
    (((b[at + 2] ?? 0) & 0x7f) << 7) |
    ((b[at + 3] ?? 0) & 0x7f)
  );
}

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.replace(/\0+$/, '').trim();
  return trimmed === '' ? undefined : trimmed;
}

/** "3", "3/12" or "03" → 3. */
function number(value: string | undefined): number | undefined {
  const match = value ? /^\s*(\d+)/.exec(value) : null;
  const n = match ? Number(match[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function sniffMime(data: Uint8Array, fallback = 'image/jpeg'): string {
  if (data[0] === 0x89 && data[1] === 0x50) return 'image/png';
  if (data[0] === 0xff && data[1] === 0xd8) return 'image/jpeg';
  if (latin1(data.subarray(0, 3)) === 'GIF') return 'image/gif';
  if (latin1(data.subarray(8, 12)) === 'WEBP') return 'image/webp';
  return fallback;
}

/* ---------------------------------------------------------------- ID3 */

// ID3v1 genres 0–79, the ones every tagger agrees on.
const GENRES = (
  'Blues|Classic Rock|Country|Dance|Disco|Funk|Grunge|Hip-Hop|Jazz|Metal|New Age|Oldies|Other|Pop|' +
  'R&B|Rap|Reggae|Rock|Techno|Industrial|Alternative|Ska|Death Metal|Pranks|Soundtrack|Euro-Techno|' +
  'Ambient|Trip-Hop|Vocal|Jazz+Funk|Fusion|Trance|Classical|Instrumental|Acid|House|Game|Sound Clip|' +
  'Gospel|Noise|Alternative Rock|Bass|Soul|Punk|Space|Meditative|Instrumental Pop|Instrumental Rock|' +
  'Ethnic|Gothic|Darkwave|Techno-Industrial|Electronic|Pop-Folk|Eurodance|Dream|Southern Rock|Comedy|' +
  'Cult|Gangsta|Top 40|Christian Rap|Pop/Funk|Jungle|Native American|Cabaret|New Wave|Psychedelic|' +
  'Rave|Showtunes|Trailer|Lo-Fi|Tribal|Acid Punk|Acid Jazz|Polka|Retro|Musical|Rock & Roll|Hard Rock'
).split('|');

/** "(17)", "(17)Rock", "17" or "Rock". */
function genre(value: string | undefined): string | undefined {
  const text = clean(value);
  if (!text) return undefined;
  const match = /^\(?(\d+)\)?(.*)$/.exec(text);
  if (!match) return text;
  return clean(match[2]) ?? GENRES[Number(match[1])];
}

function isId3(b: Uint8Array, at: number): boolean {
  return b[at] === 0x49 && b[at + 1] === 0x44 && b[at + 2] === 0x33 && (b[at + 3] ?? 0) < 0xff;
}

/** Removes the 0x00 stuffed after every 0xFF by unsynchronisation. */
function resync(b: Uint8Array): Uint8Array {
  const out = new Uint8Array(b.length);
  let n = 0;
  for (let i = 0; i < b.length; i++) {
    out[n++] = b[i] ?? 0;
    if (b[i] === 0xff && b[i + 1] === 0) i++;
  }
  return out.subarray(0, n);
}

const TEXT_ENCODINGS = ['latin1', 'utf-16', 'utf-16be', 'utf-8'];

function decodeText(b: Uint8Array, encoding: number): string {
  if (encoding === 1) {
    // UTF-16 with a byte-order mark; the decoder assumes little-endian.
    if (b[0] === 0xfe && b[1] === 0xff) return decode(b.subarray(2), 'utf-16be');
    if (b[0] === 0xff && b[1] === 0xfe) return decode(b.subarray(2), 'utf-16le');
    return decode(b, 'utf-16le');
  }
  return decode(b, TEXT_ENCODINGS[encoding] ?? 'latin1');
}

/** Index just past a string's terminator, which is two bytes wide in UTF-16. */
function terminator(b: Uint8Array, from: number, encoding: number): { end: number; next: number } {
  if (encoding === 1 || encoding === 2) {
    for (let i = from; i + 1 < b.length; i += 2) {
      if (b[i] === 0 && b[i + 1] === 0) return { end: i, next: i + 2 };
    }
  } else {
    const i = b.indexOf(0, from);
    if (i >= 0) return { end: i, next: i + 1 };
  }
  return { end: b.length, next: b.length };
}

function textFrame(data: Uint8Array): string | undefined {
  const encoding = data[0] ?? 0;
  const body = data.subarray(1);
  // v2.4 separates multiple values with a terminator; keep the first.
  return clean(decodeText(body.subarray(0, terminator(body, 0, encoding).end), encoding));
}

function pictureFrame(data: Uint8Array, v22: boolean): { type: number; picture: Picture } | null {
  const encoding = data[0] ?? 0;
  let at: number;
  let mime: string;
  if (v22) {
    const format = latin1(data.subarray(1, 4)).toUpperCase();
    mime = format === 'PNG' ? 'image/png' : 'image/jpeg';
    at = 4;
  } else {
    const end = data.indexOf(0, 1);
    if (end < 0) return null;
    mime = latin1(data.subarray(1, end)).toLowerCase();
    at = end + 1;
  }
  const type = data[at] ?? 0;
  at = terminator(data, at + 1, encoding).next;
  const image = data.subarray(at);
  if (!image.length) return null;
  if (!mime.includes('/')) mime = sniffMime(image, mime === 'png' ? 'image/png' : 'image/jpeg');
  return { type, picture: { mime, data: image.slice() } };
}

const FRAME_NAMES: Record<string, TagKey> = {
  TIT2: 'title',
  TT2: 'title',
  TPE1: 'artist',
  TP1: 'artist',
  TALB: 'album',
  TAL: 'album',
  TPE2: 'albumArtist',
  TP2: 'albumArtist',
  TRCK: 'track',
  TRK: 'track',
  TYER: 'year',
  TYE: 'year',
  TDRC: 'year',
  TCON: 'genre',
  TCO: 'genre',
};

/** Parses an ID3v2 tag at `at`, returning the tags and the tag's size. */
function readId3v2(b: Uint8Array, at = 0): { tags: AudioTags; size: number } {
  const tags: AudioTags = {};
  const version = b[at + 3] ?? 0;
  const flags = b[at + 5] ?? 0;
  const size = synchsafe(b, at + 6);
  let body = b.subarray(at + 10, at + 10 + size);
  if (flags & 0x80 && version < 4) body = resync(body);
  let pos = 0;
  if (flags & 0x40) pos = version === 4 ? synchsafe(body, 0) : u32be(body, 0) + 4;

  const v22 = version === 2;
  const header = v22 ? 6 : 10;
  let bestPicture: { type: number; picture: Picture } | null = null;
  while (pos + header <= body.length) {
    const id = latin1(body.subarray(pos, pos + (v22 ? 3 : 4)));
    if (!/^[A-Z0-9]{3,4}$/.test(id)) break; // padding
    const frameSize = v22
      ? u24be(body, pos + 3)
      : version === 4
        ? synchsafe(body, pos + 4)
        : u32be(body, pos + 4);
    const formatFlags = v22 ? 0 : (body[pos + 9] ?? 0);
    let data = body.subarray(pos + header, pos + header + frameSize);
    pos += header + frameSize;
    if (version === 4) {
      if (formatFlags & 0x0c) continue; // compressed or encrypted
      if (formatFlags & 0x01) data = data.subarray(4); // data length indicator
      if (formatFlags & 0x02 || flags & 0x80) data = resync(data);
    } else if (formatFlags & 0xc0) {
      continue;
    }

    if (id === 'APIC' || id === 'PIC') {
      const found = pictureFrame(data, v22);
      // Prefer the front cover (type 3) over other pictures.
      if (found && (!bestPicture || (found.type === 3 && bestPicture.type !== 3)))
        bestPicture = found;
      continue;
    }
    const name = FRAME_NAMES[id];
    if (!name || tags[name] !== undefined) continue;
    const text = textFrame(data);
    if (name === 'track' || name === 'year') {
      const n = number(text);
      if (n) tags[name] = n;
    } else if (name === 'genre') {
      const g = genre(text);
      if (g) tags.genre = g;
    } else if (text) {
      tags[name] = text;
    }
  }
  if (bestPicture) tags.picture = bestPicture.picture;
  const footer = version === 4 && flags & 0x10 ? 10 : 0;
  return { tags, size: 10 + size + footer };
}

function readId3v1(tail: Uint8Array | undefined): AudioTags {
  if (!tail || tail.length < 128) return {};
  const b = tail.subarray(tail.length - 128);
  if (latin1(b.subarray(0, 3)) !== 'TAG') return {};
  const text = (from: number, length: number) => clean(latin1(b.subarray(from, from + length)));
  const tags: AudioTags = {};
  const title = text(3, 30);
  const artist = text(33, 30);
  const album = text(63, 30);
  const year = number(text(93, 4));
  if (title) tags.title = title;
  if (artist) tags.artist = artist;
  if (album) tags.album = album;
  if (year) tags.year = year;
  // v1.1 keeps the track number in the comment's last byte.
  if (b[125] === 0 && b[126]) tags.track = b[126];
  const g = GENRES[b[127] ?? 255];
  if (g) tags.genre = g;
  return tags;
}

/* ---------------------------------------------------------------- MP3 */

const BITRATES = {
  // [MPEG-1, MPEG-2/2.5] × layer III, II, I (kbit/s; index 1–14)
  v1l3: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  v1l2: [32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  v1l1: [32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  v2l1: [32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  v2l23: [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const SAMPLE_RATES = [44100, 48000, 32000];

interface FrameHeader {
  bitrate: number;
  sampleRate: number;
  samplesPerFrame: number;
  /** Offset of the Xing/Info header from the frame start. */
  xingOffset: number;
  /** Bytes in this frame, header included. */
  length: number;
}

function frameHeader(b: Uint8Array, at: number): FrameHeader | null {
  const b1 = b[at + 1] ?? 0;
  const b2 = b[at + 2] ?? 0;
  const b3 = b[at + 3] ?? 0;
  if (b[at] !== 0xff || (b1 & 0xe0) !== 0xe0) return null;
  const versionBits = (b1 >> 3) & 3; // 0: 2.5, 2: 2, 3: 1
  const layerBits = (b1 >> 1) & 3; // 1: III, 2: II, 3: I
  const bitrateIndex = b2 >> 4;
  const rateIndex = (b2 >> 2) & 3;
  if (
    versionBits === 1 ||
    layerBits === 0 ||
    bitrateIndex === 0 ||
    bitrateIndex === 15 ||
    rateIndex === 3
  ) {
    return null;
  }
  const v1 = versionBits === 3;
  const layer = 4 - layerBits;
  const table = v1
    ? layer === 3
      ? BITRATES.v1l3
      : layer === 2
        ? BITRATES.v1l2
        : BITRATES.v1l1
    : layer === 1
      ? BITRATES.v2l1
      : BITRATES.v2l23;
  const sampleRate = (SAMPLE_RATES[rateIndex] ?? 44100) / (v1 ? 1 : versionBits === 2 ? 2 : 4);
  const mono = b3 >> 6 === 3;
  const bitrate = (table[bitrateIndex - 1] ?? 0) * 1000;
  const samplesPerFrame = layer === 1 ? 384 : layer === 3 && !v1 ? 576 : 1152;
  const padding = (b2 >> 1) & 1;
  return {
    bitrate,
    sampleRate,
    samplesPerFrame,
    xingOffset: 4 + (v1 ? (mono ? 17 : 32) : mono ? 9 : 17),
    length:
      layer === 1
        ? (Math.floor((12 * bitrate) / sampleRate) + padding) * 4
        : Math.floor(((samplesPerFrame / 8) * bitrate) / sampleRate) + padding,
  };
}

function mp3Duration(
  b: Uint8Array,
  start: number,
  size: number,
  tail?: Uint8Array,
): number | undefined {
  // Find the first frame, making sure the next one follows where expected
  // so random 0xFF bytes in leftover data do not count.
  const limit = Math.min(b.length - 4, start + 64 * 1024);
  for (let at = start; at < limit; at++) {
    const header = frameHeader(b, at);
    if (!header) continue;
    const next = at + header.length;
    if (next + 4 <= b.length && !frameHeader(b, next)) continue;
    const xing = at + header.xingOffset;
    const tag = latin1(b.subarray(xing, xing + 4));
    if (tag === 'Xing' || tag === 'Info') {
      const flags = u32be(b, xing + 4);
      if (flags & 1) return (u32be(b, xing + 8) * header.samplesPerFrame) / header.sampleRate;
    }
    if (latin1(b.subarray(at + 36, at + 40)) === 'VBRI') {
      return (u32be(b, at + 36 + 14) * header.samplesPerFrame) / header.sampleRate;
    }
    // Constant bitrate: estimate from what is left of the file.
    const hasV1 =
      tail &&
      tail.length >= 128 &&
      latin1(tail.subarray(tail.length - 128, tail.length - 125)) === 'TAG';
    const audio = size - at - (hasV1 ? 128 : 0);
    return audio > 0 ? (audio * 8) / header.bitrate : undefined;
  }
  return undefined;
}

function readMp3(head: Uint8Array, tail: Uint8Array | undefined, size: number): AudioTags {
  let start = 0;
  let tags: AudioTags = {};
  if (isId3(head, 0)) {
    const id3 = readId3v2(head);
    tags = id3.tags;
    start = id3.size;
  }
  // ID3v1 fills in whatever v2 did not have.
  tags = { ...readId3v1(tail), ...tags };
  const duration = mp3Duration(head, start, size, tail);
  if (duration) tags.duration = duration;
  return tags;
}

/* ---------------------------------------------------------------- WAV */

const INFO_NAMES: Record<string, TagKey> = {
  INAM: 'title',
  IART: 'artist',
  IPRD: 'album',
  ITRK: 'track',
  IPRT: 'track',
  ICRD: 'year',
  IGNR: 'genre',
};

function readWav(b: Uint8Array): AudioTags {
  let tags: AudioTags = {};
  let byteRate = 0;
  let dataSize = 0;
  for (let at = 12; at + 8 <= b.length;) {
    const id = latin1(b.subarray(at, at + 4));
    const size = u32le(b, at + 4);
    const body = b.subarray(at + 8, at + 8 + size);
    if (id === 'fmt ') byteRate = u32le(body, 8);
    else if (id === 'data') dataSize = size;
    else if (id === 'LIST' && latin1(body.subarray(0, 4)) === 'INFO') {
      for (let i = 4; i + 8 <= body.length;) {
        const key = latin1(body.subarray(i, i + 4));
        const length = u32le(body, i + 4);
        const name = INFO_NAMES[key];
        const value = clean(decode(body.subarray(i + 8, i + 8 + length), 'utf-8'));
        if (name && value && tags[name] === undefined) {
          if (name === 'track' || name === 'year') {
            const n = number(value);
            if (n) tags[name] = n;
          } else {
            tags[name] = value;
          }
        }
        i += 8 + length + (length & 1);
      }
    } else if ((id === 'id3 ' || id === 'ID3 ') && isId3(body, 0)) {
      tags = { ...tags, ...readId3v2(body).tags };
    }
    // Chunks are padded to an even length.
    at += 8 + size + (size & 1);
  }
  if (byteRate && dataSize) tags.duration = dataSize / byteRate;
  return tags;
}

/* -------------------------------------------------- Vorbis comments */

const COMMENT_NAMES: Record<string, TagKey> = {
  TITLE: 'title',
  ARTIST: 'artist',
  ALBUM: 'album',
  ALBUMARTIST: 'albumArtist',
  'ALBUM ARTIST': 'albumArtist',
  TRACKNUMBER: 'track',
  DATE: 'year',
  YEAR: 'year',
  GENRE: 'genre',
};

/** FLAC's picture block, also found base64-encoded in Ogg comments. */
function flacPicture(b: Uint8Array): { type: number; picture: Picture } | null {
  const type = u32be(b, 0);
  const mimeLength = u32be(b, 4);
  const mime = latin1(b.subarray(8, 8 + mimeLength));
  let at = 8 + mimeLength;
  at += 4 + u32be(b, at); // description
  at += 16; // width, height, depth, colours
  const length = u32be(b, at);
  const data = b.subarray(at + 4, at + 4 + length);
  if (!data.length) return null;
  return {
    type,
    picture: { mime: mime.includes('/') ? mime : sniffMime(data), data: data.slice() },
  };
}

function readComments(b: Uint8Array, tags: AudioTags): void {
  let at = 4 + u32le(b, 0); // vendor string
  const count = u32le(b, at);
  at += 4;
  let bestPicture: { type: number; picture: Picture } | null = null;
  for (let i = 0; i < count && at + 4 <= b.length; i++) {
    const length = u32le(b, at);
    const comment = decode(b.subarray(at + 4, at + 4 + length), 'utf-8');
    at += 4 + length;
    const eq = comment.indexOf('=');
    if (eq < 0) continue;
    const key = comment.slice(0, eq).toUpperCase();
    const value = comment.slice(eq + 1);
    if (key === 'METADATA_BLOCK_PICTURE') {
      try {
        const bytes = Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
        const found = flacPicture(bytes);
        if (found && (!bestPicture || (found.type === 3 && bestPicture.type !== 3)))
          bestPicture = found;
      } catch {
        // Not valid base64; ignore the picture.
      }
      continue;
    }
    const name = COMMENT_NAMES[key];
    if (!name || tags[name] !== undefined) continue;
    if (name === 'track' || name === 'year') {
      const n = number(value);
      if (n) tags[name] = n;
    } else {
      const text = clean(value);
      if (text) tags[name] = text;
    }
  }
  if (bestPicture && !tags.picture) tags.picture = bestPicture.picture;
}

/* --------------------------------------------------------------- FLAC */

function readFlac(b: Uint8Array, _size: number): AudioTags {
  const tags: AudioTags = {};
  let bestPicture: { type: number; picture: Picture } | null = null;
  for (let at = 4; at + 4 <= b.length;) {
    const header = b[at] ?? 0;
    const type = header & 0x7f;
    const length = u24be(b, at + 1);
    const body = b.subarray(at + 4, at + 4 + length);
    if (type === 0 && body.length >= 18) {
      // 20-bit sample rate, then 36-bit total sample count.
      const sampleRate = ((body[10] ?? 0) << 12) | ((body[11] ?? 0) << 4) | ((body[12] ?? 0) >> 4);
      const total = ((body[13] ?? 0) & 0x0f) * 2 ** 32 + u32be(body, 14);
      if (sampleRate && total) tags.duration = total / sampleRate;
    } else if (type === 4) {
      readComments(body, tags);
    } else if (type === 6 && body.length === length) {
      const found = flacPicture(body);
      if (found && (!bestPicture || (found.type === 3 && bestPicture.type !== 3)))
        bestPicture = found;
    }
    if (header & 0x80) break; // last block
    at += 4 + length;
  }
  if (bestPicture) tags.picture = bestPicture.picture;
  return tags;
}

/* ---------------------------------------------------------------- Ogg */

/** Reassembles the first few packets of the first logical stream. */
function oggPackets(b: Uint8Array, wanted: number): Uint8Array[] {
  const packets: Uint8Array[] = [];
  let current: Uint8Array[] = [];
  for (let at = 0; at + 27 <= b.length && packets.length < wanted;) {
    if (latin1(b.subarray(at, at + 4)) !== 'OggS') break;
    const segments = b[at + 26] ?? 0;
    let data = at + 27 + segments;
    for (let i = 0; i < segments; i++) {
      const length = b[at + 27 + i] ?? 0;
      current.push(b.subarray(data, data + length));
      data += length;
      if (length < 255) {
        const total = current.reduce((n, part) => n + part.length, 0);
        const packet = new Uint8Array(total);
        let offset = 0;
        for (const part of current) {
          packet.set(part, offset);
          offset += part.length;
        }
        packets.push(packet);
        current = [];
        if (packets.length >= wanted) break;
      }
    }
    at = data;
  }
  return packets;
}

/** The granule position of the last page in `tail`. */
function lastGranule(tail: Uint8Array): number | null {
  for (let at = tail.length - 27; at >= 0; at--) {
    if (tail[at] === 0x4f && latin1(tail.subarray(at, at + 4)) === 'OggS') {
      const low = u32le(tail, at + 6);
      const high = u32le(tail, at + 10);
      if (high === 0xffffffff) continue; // no granule on this page
      return high * 2 ** 32 + low;
    }
  }
  return null;
}

function readOgg(head: Uint8Array, tail: Uint8Array | undefined): AudioTags {
  const tags: AudioTags = {};
  const [identification, comments] = oggPackets(head, 2);
  if (!identification) return tags;
  let sampleRate = 0;
  let preSkip = 0;
  if (latin1(identification.subarray(0, 7)) === '\x01vorbis') {
    sampleRate = u32le(identification, 12);
    if (comments && latin1(comments.subarray(0, 7)) === '\x03vorbis')
      readComments(comments.subarray(7), tags);
  } else if (latin1(identification.subarray(0, 8)) === 'OpusHead') {
    sampleRate = 48000; // Opus granules always count 48 kHz samples
    preSkip = u16le(identification, 10);
    if (comments && latin1(comments.subarray(0, 8)) === 'OpusTags')
      readComments(comments.subarray(8), tags);
  }
  const granule = tail ? lastGranule(tail) : null;
  if (sampleRate && granule) tags.duration = Math.max(0, granule - preSkip) / sampleRate;
  return tags;
}
