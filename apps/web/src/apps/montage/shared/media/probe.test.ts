import { describe, expect, it, vi } from 'vitest';

vi.mock('@/system/fs', () => ({ fs: {} }));
const { isImportable, probeInput } = await import('./probe');

function videoTrack(decodable = true) {
  return {
    canDecode: () => Promise.resolve(decodable),
    getCodec: () => Promise.resolve('hevc'),
    getSquarePixelWidth: () => Promise.resolve(1920),
    getSquarePixelHeight: () => Promise.resolve(1080),
    getRotation: () => Promise.resolve(90),
    computeFrameRateMetrics: () => Promise.resolve({ bestGuessFrameRate: 29.97 }),
  };
}

const audioTrack = {
  canDecode: () => Promise.resolve(true),
  getCodec: () => Promise.resolve('aac'),
  getNumberOfChannels: () => Promise.resolve(2),
  getSampleRate: () => Promise.resolve(44100),
};

function input(video: unknown, audio: unknown) {
  return {
    computeDuration: () => Promise.resolve(12.5),
    getPrimaryVideoTrack: () => Promise.resolve(video),
    getPrimaryAudioTrack: () => Promise.resolve(audio),
  } as unknown as Parameters<typeof probeInput>[0];
}

describe('probeInput', () => {
  it('reads video and audio streams', async () => {
    const info = await probeInput(input(videoTrack(), audioTrack), 999);
    expect(info).toMatchObject({
      duration: 12.5,
      hasVideo: true,
      hasAudio: true,
      width: 1920,
      height: 1080,
      rotation: 90,
      rate: { num: 30000, den: 1001 },
      videoCodec: 'hevc',
      audioCodec: 'aac',
      channels: 2,
      sampleRate: 44100,
      size: 999,
    });
  });

  it('keeps the audio of a video the browser can’t decode', async () => {
    const info = await probeInput(input(videoTrack(false), audioTrack), 1);
    expect(info.hasVideo).toBe(false);
    expect(info.hasAudio).toBe(true);
  });

  it('refuses files with nothing playable', async () => {
    await expect(probeInput(input(videoTrack(false), null), 1)).rejects.toThrow(
      'can’t decode HEVC',
    );
    await expect(probeInput(input(null, null), 1)).rejects.toThrow('no video or audio');
  });

  it('recognises media files by name', () => {
    expect(isImportable('clip.MOV')).toBe(true);
    expect(isImportable('song.mp3')).toBe(true);
    expect(isImportable('photo.jpg')).toBe(true);
    expect(isImportable('notes.txt')).toBe(false);
  });
});
