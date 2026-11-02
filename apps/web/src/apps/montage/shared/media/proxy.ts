/**
 * Proxies: small copies of video files, as Premiere's Create Proxies makes,
 * that the monitors can play instead of heavy footage. A proxy is at most
 * 1280 pixels wide, with a key frame every half second so scrubbing seeks
 * quickly, and has no sound, which always plays from the original. Its
 * timestamps are the original's, so a time in one is the same picture in
 * the other.
 */
import {
  BufferTarget,
  Conversion,
  getFirstEncodableVideoCodec,
  type Input,
  Mp4OutputFormat,
  Output,
  Quality,
} from 'mediabunny';

import { fs } from '@/system/fs';
import { join, stem } from '@/system/fs/paths';

/** The widest a proxy is. */
export const PROXY_WIDTH = 1280;
/** Seconds between key frames. */
const KEY_FRAME_INTERVAL = 0.5;

/** Proxies are made in ~/Videos/Proxies. */
export function proxyFolder(): string {
  return join(fs.home(), 'Videos', 'Proxies');
}

/** The file name of the `n`th proxy made of a file called `name`. */
export function proxyName(name: string, n = 1): string {
  return `${stem(name)}_Proxy${n > 1 ? ` ${String(n)}` : ''}.mp4`;
}

const even = (size: number) => Math.max(2, 2 * Math.floor(size / 2));

/** A proxy's size for a picture `width` × `height`: no wider than either it or PROXY_WIDTH, in even pixels as encoders like. */
export function proxySize(width: number, height: number): { width: number; height: number } {
  const shown = Math.min(width, PROXY_WIDTH);
  return { width: even(shown), height: even((shown * height) / Math.max(1, width)) };
}

/** Makes a proxy of a video file; `onProgress` hears how far along it is, 0 to 1. */
export async function transcodeProxy(
  input: Input,
  onProgress?: (progress: number) => void,
): Promise<Uint8Array> {
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error('It has no video.');
  const size = proxySize(await track.getDisplayWidth(), await track.getDisplayHeight());
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], size);
  if (!codec) throw new Error('This browser can’t encode video for proxies.');
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const conversion = await Conversion.init({
    input,
    output,
    tracks: 'primary',
    video: {
      ...size,
      fit: 'fill',
      codec,
      quality: new Quality('medium'),
      keyFrameInterval: KEY_FRAME_INTERVAL,
      forceTranscode: true,
      // Turned the way it shows, so the proxy's size is the picture's.
      allowTransformationMetadata: false,
    },
    audio: { discard: true },
    // From zero rather than the first frame, so timestamps stay the original's.
    trim: { start: 0 },
    showWarnings: false,
  });
  if (!conversion.isValid) throw new Error('Its video can’t be read for a proxy.');
  if (onProgress)
    conversion.onProgress = (progress) => {
      onProgress(progress);
    };
  await conversion.execute();
  if (!target.buffer) throw new Error('The proxy came out empty.');
  return new Uint8Array(target.buffer);
}
