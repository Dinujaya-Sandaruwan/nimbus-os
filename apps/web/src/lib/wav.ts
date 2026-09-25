/**
 * Writes 16-bit PCM WAV files, with song information in a RIFF INFO
 * list so music players (including ours) can show a title and artist.
 */

export interface WavInfo {
  title?: string;
  artist?: string;
  album?: string;
  track?: number;
  year?: number;
  genre?: string;
}

const INFO_KEYS: [keyof WavInfo, string][] = [
  ['title', 'INAM'],
  ['artist', 'IART'],
  ['album', 'IPRD'],
  ['track', 'ITRK'],
  ['year', 'ICRD'],
  ['genre', 'IGNR'],
];

const encoder = new TextEncoder();

function infoChunk(info: WavInfo): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const [name, key] of INFO_KEYS) {
    const value = info[name];
    if (value === undefined || value === '') continue;
    const text = encoder.encode(`${String(value)}\0`);
    const part = new Uint8Array(8 + text.length + (text.length & 1));
    const view = new DataView(part.buffer);
    part.set(encoder.encode(key), 0);
    view.setUint32(4, text.length, true);
    part.set(text, 8);
    parts.push(part);
  }
  if (!parts.length) return new Uint8Array(0);
  const size = 4 + parts.reduce((n, p) => n + p.length, 0);
  const chunk = new Uint8Array(8 + size);
  const view = new DataView(chunk.buffer);
  chunk.set(encoder.encode('LIST'), 0);
  view.setUint32(4, size, true);
  chunk.set(encoder.encode('INFO'), 8);
  let at = 12;
  for (const part of parts) {
    chunk.set(part, at);
    at += part.length;
  }
  return chunk;
}

/** Encodes one Float32Array per channel (all the same length). */
export function encodeWav(
  channels: Float32Array[],
  sampleRate: number,
  info: WavInfo = {},
): Uint8Array<ArrayBuffer> {
  const count = channels.length;
  const frames = channels[0]?.length ?? 0;
  const dataSize = frames * count * 2;
  const list = infoChunk(info);
  const out = new Uint8Array(12 + 24 + list.length + 8 + dataSize);
  const view = new DataView(out.buffer);
  out.set(encoder.encode('RIFF'), 0);
  view.setUint32(4, out.length - 8, true);
  out.set(encoder.encode('WAVE'), 8);

  out.set(encoder.encode('fmt '), 12);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, count, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * count * 2, true);
  view.setUint16(32, count * 2, true);
  view.setUint16(34, 16, true);

  out.set(list, 36);
  let at = 36 + list.length;
  out.set(encoder.encode('data'), at);
  view.setUint32(at + 4, dataSize, true);
  at += 8;
  for (let i = 0; i < frames; i++) {
    for (const channel of channels) {
      const sample = Math.max(-1, Math.min(1, channel[i] ?? 0));
      view.setInt16(at, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      at += 2;
    }
  }
  return out;
}
