/** Finding out what a media file holds: its streams, length, size and rate. */
import { UnsupportedInputFormatError, type Input } from 'mediabunny';

import { fs } from '@/system/fs';
import { typeOfName } from '@/system/fs/types';
import type { MediaInfo } from '../model/types';
import { nearestFrameRate } from '../time';
import { getInput } from './input';

/** Whether Montage can import a file, judging by its name. */
export function isImportable(name: string): boolean {
  const { category } = typeOfName(name);
  return category === 'video' || category === 'audio' || category === 'image';
}

type ProbeInput = Pick<Input, 'computeDuration' | 'getPrimaryVideoTrack' | 'getPrimaryAudioTrack'>;

/** What an opened media file holds. Throws if it has nothing Montage can play. */
export async function probeInput(input: ProbeInput, size: number): Promise<MediaInfo> {
  const [video, audio] = await Promise.all([
    input.getPrimaryVideoTrack(),
    input.getPrimaryAudioTrack(),
  ]);
  const playableVideo = video && (await video.canDecode()) ? video : null;
  const playableAudio = audio && (await audio.canDecode()) ? audio : null;
  if (!playableVideo && !playableAudio) {
    const codec = (await video?.getCodec()) ?? (await audio?.getCodec());
    throw new Error(
      codec
        ? `This browser can’t decode ${codec.toUpperCase()} media.`
        : 'The file has no video or audio.',
    );
  }
  const info: MediaInfo = {
    duration: await input.computeDuration(),
    still: false,
    hasVideo: Boolean(playableVideo),
    hasAudio: Boolean(playableAudio),
    width: 0,
    height: 0,
    rotation: 0,
    rate: null,
    videoCodec: (await video?.getCodec()) ?? null,
    audioCodec: (await audio?.getCodec()) ?? null,
    channels: 0,
    sampleRate: 0,
    size,
  };
  if (playableVideo) {
    const [width, height, rotation, metrics] = await Promise.all([
      playableVideo.getSquarePixelWidth(),
      playableVideo.getSquarePixelHeight(),
      playableVideo.getRotation(),
      playableVideo.computeFrameRateMetrics(),
    ]);
    Object.assign(info, {
      width,
      height,
      rotation,
      rate: nearestFrameRate(metrics.bestGuessFrameRate),
    });
  }
  if (playableAudio) {
    info.channels = await playableAudio.getNumberOfChannels();
    info.sampleRate = await playableAudio.getSampleRate();
  }
  return info;
}

async function probeImage(path: string, size: number): Promise<MediaInfo> {
  const bitmap = await createImageBitmap(new Blob([await fs.read(path)]));
  const { width, height } = bitmap;
  bitmap.close();
  return {
    duration: 0,
    still: true,
    hasVideo: true,
    hasAudio: false,
    width,
    height,
    rotation: 0,
    rate: null,
    videoCodec: null,
    audioCodec: null,
    channels: 0,
    sampleRate: 0,
    size,
  };
}

/** Probes a file in the Linux filesystem, with errors worded for people. */
export async function probeMedia(path: string): Promise<MediaInfo> {
  const entry = await fs.stat(path);
  if (!entry) throw new Error('The file can’t be found.');
  try {
    if (typeOfName(path).category === 'image') return await probeImage(path, entry.size);
    return await probeInput(await getInput(path), entry.size);
  } catch (error) {
    if (error instanceof UnsupportedInputFormatError)
      throw new Error('Montage doesn’t support this file format.', { cause: error });
    if (error instanceof DOMException && error.name === 'InvalidStateError')
      throw new Error('The image couldn’t be read.', { cause: error });
    throw error;
  }
}
