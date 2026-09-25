import { describe, expect, it } from 'vitest';

import { readTags, wantedHeadSize } from './audio-tags';
import { encodeWav } from './wav';

const utf8 = (s: string) => new TextEncoder().encode(s);
const latin1 = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

function concat(...parts: (Uint8Array | number[])[]): Uint8Array {
  const arrays = parts.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p)));
  const out = new Uint8Array(arrays.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of arrays) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const safe = (n: number) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];

function utf16(s: string): Uint8Array {
  const out = [0xff, 0xfe];
  for (const c of s) {
    const code = c.charCodeAt(0);
    out.push(code & 255, code >> 8);
  }
  return Uint8Array.from(out);
}

function frame(version: 2 | 3 | 4, id: string, data: Uint8Array): Uint8Array {
  if (version === 2)
    return concat(
      latin1(id),
      [(data.length >> 16) & 255, (data.length >> 8) & 255, data.length & 255],
      data,
    );
  return concat(latin1(id), version === 4 ? safe(data.length) : be32(data.length), [0, 0], data);
}

function id3(version: 2 | 3 | 4, frames: Uint8Array[], flags = 0, padding = 16): Uint8Array {
  const body = concat(...frames, new Uint8Array(padding));
  return concat(latin1('ID3'), [version, 0, flags], safe(body.length), body);
}

const text = (s: string, encoding = 0) =>
  concat([encoding], encoding === 1 ? utf16(s) : encoding === 3 ? utf8(s) : latin1(s));

/** MPEG-1 layer III, 128 kbit/s, 44.1 kHz frames (417 bytes each). */
function mp3Frames(count: number, mono = false): Uint8Array {
  const one = new Uint8Array(417);
  one.set([0xff, 0xfb, 0x90, mono ? 0xc0 : 0x00]);
  return concat(...Array.from({ length: count }, () => one));
}

describe('ID3v2', () => {
  it('reads v2.3 text frames in latin1 and UTF-16', () => {
    const tag = id3(3, [
      frame(3, 'TIT2', text('Night Drive')),
      frame(3, 'TPE1', text('Ünïcode Ärtist', 1)),
      frame(3, 'TALB', text('Roads')),
      frame(3, 'TRCK', text('3/12')),
      frame(3, 'TYER', text('2019')),
      frame(3, 'TCON', text('(17)')),
    ]);
    const tags = readTags({ head: concat(tag, mp3Frames(3)), size: tag.length + 417 * 3 });
    expect(tags).toMatchObject({
      title: 'Night Drive',
      artist: 'Ünïcode Ärtist',
      album: 'Roads',
      track: 3,
      year: 2019,
      genre: 'Rock',
    });
  });

  it('reads v2.4 frames in UTF-8 and keeps the first of several values', () => {
    const tag = id3(4, [
      frame(4, 'TIT2', text('Café\0Second', 3)),
      frame(4, 'TDRC', text('2021-05-01', 3)),
      frame(4, 'TCON', text('Synthwave', 3)),
    ]);
    expect(readTags({ head: tag, size: tag.length })).toMatchObject({
      title: 'Café',
      year: 2021,
      genre: 'Synthwave',
    });
  });

  it('reads v2.2 frames', () => {
    const tag = id3(2, [frame(2, 'TT2', text('Old Tag')), frame(2, 'TP1', text('Someone'))]);
    expect(readTags({ head: tag, size: tag.length })).toMatchObject({
      title: 'Old Tag',
      artist: 'Someone',
    });
  });

  it('undoes unsynchronisation', () => {
    // "ÿx" with a stuffed zero after the 0xFF.
    const data = Uint8Array.from([0, 0xff, 0x00, 0x78]);
    const raw = concat(latin1('TIT2'), be32(3), [0, 0], data);
    const tag = concat(latin1('ID3'), [3, 0, 0x80], safe(raw.length), raw);
    expect(readTags({ head: tag, size: tag.length }).title).toBe('ÿx');
  });

  it('prefers the front cover among several pictures', () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    const jpeg = Uint8Array.from([0xff, 0xd8, 9, 9]);
    const apic = (type: number, image: Uint8Array, mime: string) =>
      frame(3, 'APIC', concat([0], latin1(`${mime}\0`), [type], latin1('desc\0'), image));
    const tag = id3(3, [apic(4, jpeg, 'image/jpeg'), apic(3, png, 'image/png')]);
    const tags = readTags({ head: tag, size: tag.length });
    expect(tags.picture?.mime).toBe('image/png');
    expect([...(tags.picture?.data ?? [])]).toEqual([...png]);
  });

  it('asks for more of the file when the tag is larger than what was read', () => {
    const tag = id3(3, [frame(3, 'APIC', new Uint8Array(300_000))]);
    expect(wantedHeadSize(tag.subarray(0, 1000))).toBe(tag.length + 4096);
    expect(wantedHeadSize(latin1('RIFF'))).toBe(4);
  });
});

describe('ID3v1', () => {
  it('fills in what the v2 tag lacks', () => {
    const v1 = new Uint8Array(128);
    v1.set(latin1('TAG'));
    v1.set(latin1('Old Title'), 3);
    v1.set(latin1('Old Artist'), 33);
    v1.set(latin1('1999'), 93);
    v1[126] = 7;
    v1[127] = 8; // Jazz
    const tag = id3(3, [frame(3, 'TIT2', text('New Title'))]);
    const file = concat(tag, mp3Frames(2), v1);
    const tags = readTags({
      head: file,
      tail: file.subarray(Math.max(0, file.length - 1024)),
      size: file.length,
    });
    expect(tags).toMatchObject({
      title: 'New Title',
      artist: 'Old Artist',
      year: 1999,
      track: 7,
      genre: 'Jazz',
    });
  });
});

describe('MP3 duration', () => {
  it('estimates constant bitrate files from their size', () => {
    const file = mp3Frames(100);
    const tags = readTags({ head: file, size: file.length });
    expect(tags.duration).toBeCloseTo((file.length * 8) / 128_000, 3);
  });

  it('uses the Xing frame count for variable bitrate files', () => {
    const file = mp3Frames(4, true);
    file.set(latin1('Xing'), 21);
    file.set(be32(1), 25);
    file.set(be32(1000), 29);
    const tags = readTags({ head: file, size: 10_000_000 });
    expect(tags.duration).toBeCloseTo((1000 * 1152) / 44100, 3);
  });

  it('skips stray sync bytes before the first real frame', () => {
    const file = concat([0xff, 0xfb, 0x90, 0, 1, 2, 3], mp3Frames(3));
    const tags = readTags({ head: file, size: file.length });
    expect(tags.duration).toBeCloseTo(((file.length - 7) * 8) / 128_000, 3);
  });
});

describe('WAV', () => {
  it('reads the INFO list and duration written by encodeWav', () => {
    const samples = new Float32Array(22050);
    const wav = encodeWav([samples, samples], 22050, {
      title: 'Tide',
      artist: 'Nimbus',
      album: 'Sessions',
      track: 2,
      year: 2026,
    });
    expect(readTags({ head: wav, size: wav.length })).toEqual({
      title: 'Tide',
      artist: 'Nimbus',
      album: 'Sessions',
      track: 2,
      year: 2026,
      duration: 1,
    });
  });

  it('writes clamped 16-bit samples', () => {
    const wav = encodeWav([Float32Array.from([0, 1, -1, 2])], 8000);
    const view = new DataView(wav.buffer);
    const data = wav.length - 8;
    expect([0, 1, 2, 3].map((i) => view.getInt16(data + i * 2, true))).toEqual([
      0, 32767, -32768, 32767,
    ]);
  });
});

function vorbisComments(comments: string[]): Uint8Array {
  const vendor = utf8('test');
  return concat(
    le32(vendor.length),
    vendor,
    le32(comments.length),
    ...comments.map((c) => concat(le32(utf8(c).length), utf8(c))),
  );
}

describe('FLAC', () => {
  it('reads the stream info and Vorbis comments', () => {
    const info = new Uint8Array(34);
    const rate = 44100;
    const total = 441000;
    info[10] = rate >> 12;
    info[11] = (rate >> 4) & 255;
    info[12] = ((rate & 15) << 4) | (1 << 1);
    info[13] = 15 << 4;
    info.set(be32(total), 14);
    const comments = vorbisComments([
      'TITLE=Glass',
      'artist=Echo',
      'TRACKNUMBER=04',
      'DATE=2020-01-01',
    ]);
    const file = concat(
      latin1('fLaC'),
      [0, 0, 0, 34],
      info,
      [0x84, 0, (comments.length >> 8) & 255, comments.length & 255],
      comments,
    );
    expect(readTags({ head: file, size: file.length })).toEqual({
      title: 'Glass',
      artist: 'Echo',
      track: 4,
      year: 2020,
      duration: 10,
    });
  });
});

function oggPage(granule: number, packets: Uint8Array[]): Uint8Array {
  const lacing: number[] = [];
  for (const packet of packets) {
    let left = packet.length;
    while (left >= 255) {
      lacing.push(255);
      left -= 255;
    }
    lacing.push(left);
  }
  return concat(
    latin1('OggS'),
    [0, 0],
    le32(granule),
    le32(0),
    le32(1),
    le32(0),
    le32(0),
    [lacing.length],
    lacing,
    ...packets,
  );
}

describe('Ogg', () => {
  it('reads Vorbis comments and the length from the last page', () => {
    const ident = concat(latin1('\x01vorbis'), le32(0), [2], le32(44100), new Uint8Array(14));
    const long = 'Long Comment'.padEnd(300, '!');
    const comments = concat(latin1('\x03vorbis'), vorbisComments([`TITLE=${long}`]));
    const head = concat(oggPage(0, [ident]), oggPage(0, [comments]));
    const tail = oggPage(44100 * 3, [new Uint8Array(10)]);
    const tags = readTags({ head, tail, size: head.length + tail.length });
    expect(tags.title).toBe(long);
    expect(tags.duration).toBe(3);
  });

  it('subtracts the Opus pre-skip', () => {
    const ident = concat(latin1('OpusHead'), [1, 2], [0x38, 0x01], le32(48000), [0, 0, 0]);
    const tags = concat(latin1('OpusTags'), vorbisComments(['ARTIST=Opal']));
    const head = concat(oggPage(0, [ident]), oggPage(0, [tags]));
    const tail = oggPage(96000 + 312, []);
    expect(readTags({ head, tail, size: 1 })).toEqual({ artist: 'Opal', duration: 2 });
  });
});
