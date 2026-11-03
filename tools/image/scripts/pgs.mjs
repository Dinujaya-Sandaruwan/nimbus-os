// Reads Blu-ray subtitles (PGS, a .sup file), which are pictures rather than text,
// so that they can be read by OCR (subtitle-ocr.swift). See the format at
// https://blog.thescorpius.com/index.php/2017/07/15/presentation-graphic-stream-sup-files-bluray-subtitle-format/
import { deflateSync } from 'node:zlib';

const PDS = 0x14;
const ODS = 0x15;
const PCS = 0x16;
const END = 0x80;

/** The segments of a stream, in order. Stops at anything that isn't a segment. */
export function* segments(data) {
  let at = 0;
  while (at + 13 <= data.length && data[at] === 0x50 && data[at + 1] === 0x47) {
    const pts = data.readUInt32BE(at + 2);
    const type = data[at + 10];
    const size = data.readUInt16BE(at + 11);
    yield { pts, type, body: data.subarray(at + 13, at + 13 + size) };
    at += 13 + size;
  }
}

/** Unpacks run-length encoded lines of palette indexes into width * height bytes. */
export function decodeRle(rle, width, height) {
  const pixels = new Uint8Array(width * height);
  let x = 0;
  let y = 0;
  let at = 0;
  while (at < rle.length && y < height) {
    const first = rle[at++];
    if (first !== 0) {
      if (x < width) pixels[y * width + x] = first;
      x++;
      continue;
    }
    const flags = rle[at++];
    if (flags === 0) {
      x = 0;
      y++;
      continue;
    }
    const long = flags & 0x40;
    const coloured = flags & 0x80;
    let length = flags & 0x3f;
    if (long) length = (length << 8) | rle[at++];
    const colour = coloured ? rle[at++] : 0;
    if (colour) {
      const row = y * width;
      pixels.fill(colour, row + x, row + Math.min(x + length, width));
    }
    x += length;
  }
  return pixels;
}

const parsePalette = (body, palettes) => {
  const palette = palettes.get(body[0]) ?? new Map();
  for (let at = 2; at + 5 <= body.length; at += 5) {
    palette.set(body[at], { y: body[at + 1], alpha: body[at + 4] });
  }
  palettes.set(body[0], palette);
};

const parseComposition = (body) => {
  const count = body[10];
  const objects = [];
  let at = 11;
  for (let i = 0; i < count; i++) {
    objects.push({
      id: body.readUInt16BE(at),
      x: body.readUInt16BE(at + 3),
      y: body.readUInt16BE(at + 5),
    });
    at += body[at + 3 - 1] & 0x40 ? 16 : 8;
  }
  return { paletteId: body[9], objects };
};

/**
 * Black text on white, whatever colour it was shown in, and cropped: what OCR
 * reads best. Returns null for a screen with nothing to see.
 */
function compose({ objects, paletteId }, bitmaps, palettes) {
  const palette = palettes.get(paletteId);
  const shown = objects.map((object) => ({ ...object, bitmap: bitmaps.get(object.id) }));
  if (!palette || shown.some(({ bitmap }) => !bitmap)) return null;
  const left = Math.min(...shown.map((o) => o.x));
  const top = Math.min(...shown.map((o) => o.y));
  const right = Math.max(...shown.map((o) => o.x + o.bitmap.width));
  const bottom = Math.max(...shown.map((o) => o.y + o.bitmap.height));
  const margin = 12;
  const width = right - left + margin * 2;
  const height = bottom - top + margin * 2;
  const image = new Uint8Array(width * height).fill(255);
  for (const { x, y, bitmap } of shown) {
    const pixels = decodeRle(bitmap.rle(), bitmap.width, bitmap.height);
    for (let row = 0; row < bitmap.height; row++) {
      for (let col = 0; col < bitmap.width; col++) {
        const colour = palette.get(pixels[row * bitmap.width + col]);
        if (!colour) continue;
        const ink = (colour.y * colour.alpha) / 255;
        image[(y - top + margin + row) * width + x - left + margin + col] = 255 - ink;
      }
    }
  }
  return { width, height, image, y: top };
}

/**
 * Every subtitle in a .sup file as { start, end, width, height, image, y }, with
 * times in milliseconds and `image` as one grey byte a pixel.
 */
export function readSubtitles(data) {
  const palettes = new Map();
  const bitmaps = new Map();
  const shown = [];
  let composition = null;
  let open = null;
  const close = (end) => {
    if (open) shown.push({ ...open, end });
    open = null;
  };
  for (const { pts, type, body } of segments(data)) {
    if (type === PCS) {
      composition = parseComposition(body);
      composition.at = Math.round(pts / 90);
    } else if (type === PDS) {
      parsePalette(body, palettes);
    } else if (type === ODS) {
      const id = body.readUInt16BE(0);
      const first = body[3] & 0x80;
      if (first) {
        const parts = [body.subarray(11)];
        bitmaps.set(id, {
          width: body.readUInt16BE(7),
          height: body.readUInt16BE(9),
          parts,
          rle: () => Buffer.concat(parts),
        });
      } else {
        bitmaps.get(id)?.parts.push(body.subarray(4));
      }
    } else if (type === END && composition) {
      close(composition.at);
      if (composition.objects.length) {
        const picture = compose(composition, bitmaps, palettes);
        if (picture) open = { ...picture, start: composition.at };
      }
      composition = null;
    }
  }
  return shown;
}

/** One grey image as a PNG, which is all Vision needs. */
export function greyPng(width, height, image) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (bytes) => {
    let c = 0xffffffff;
    for (const byte of bytes) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (name, body) => {
    const named = Buffer.concat([Buffer.from(name, 'latin1'), body]);
    const out = Buffer.alloc(named.length + 8);
    out.writeUInt32BE(body.length, 0);
    named.copy(out, 4);
    out.writeUInt32BE(crc(named), named.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits
  header[9] = 0; // grey
  const lines = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    Buffer.from(image.buffer, image.byteOffset + y * width, width).copy(lines, y * (width + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(lines)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const pad = (n, size = 2) => String(n).padStart(size, '0');

/** A time in milliseconds the way a .srt file writes it. */
export function srtTime(ms) {
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(Math.floor(ms % 1000), 3)}`;
}

/** Cues of { start, end, text } as a .srt file. Cues with no text are left out. */
export function toSrt(cues) {
  return cues
    .filter((cue) => cue.text.trim())
    .map((cue, index) => `${index + 1}\n${srtTime(cue.start)} --> ${srtTime(cue.end)}\n${cue.text.trim()}\n`)
    .join('\n');
}
