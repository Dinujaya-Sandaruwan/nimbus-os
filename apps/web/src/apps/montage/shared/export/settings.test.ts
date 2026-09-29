import { describe, expect, it } from 'vitest';

import { fixture } from '../edit/testing';
import {
  defaultSettings,
  exportFrames,
  exportName,
  frameCount,
  PRESETS,
  presetSize,
  sequenceFrameAt,
  videoCodecs,
} from './settings';

const preset = (id: string) => PRESETS.find((p) => p.id === id)!;

describe('export settings', () => {
  it('matches the sequence or takes a preset size, always even', () => {
    const { sequence } = fixture();
    expect(presetSize(preset('match'), sequence)).toEqual({ width: 1920, height: 1080 });
    expect(presetSize(preset('match'), { ...sequence, width: 1081, height: 607 })).toEqual({
      width: 1082,
      height: 608,
    });
    expect(presetSize(preset('vertical'), sequence)).toEqual({ width: 1080, height: 1920 });
  });

  it('exports the whole sequence, or in to out when marked', () => {
    const { sequence, clip, build } = fixture();
    const cut = build([[clip('a', 0, 90), clip('b', 90, 60)]]);
    expect(exportFrames(cut, 'entire')).toEqual({ from: 0, to: 150 });
    const marked = { ...cut, inPoint: 30, outPoint: null };
    expect(exportFrames(marked, 'in-out')).toEqual({ from: 30, to: 150 });
    expect(exportFrames({ ...cut, inPoint: 30, outPoint: 60 }, 'in-out')).toEqual({
      from: 30,
      to: 60,
    });
    expect(exportFrames(cut, 'in-out')).toEqual({ from: 0, to: 150 });
    expect(exportFrames(sequence, 'entire')).toBeNull();
    expect(defaultSettings(marked).range).toBe('in-out');
    expect(defaultSettings(cut)).toMatchObject({
      format: 'mp4',
      codec: 'auto',
      width: 1920,
      range: 'entire',
      captions: false,
    });
  });

  it('picks the sequence frame for each export frame at another rate', () => {
    const thirty = { num: 30, den: 1 };
    const sixty = { num: 60, den: 1 };
    const film = { num: 24000, den: 1001 };
    expect([0, 1, 2, 3].map((i) => sequenceFrameAt(i, 10, thirty, sixty))).toEqual([
      10, 10, 11, 11,
    ]);
    expect([0, 1, 2].map((i) => sequenceFrameAt(i, 0, sixty, thirty))).toEqual([0, 2, 4]);
    expect(sequenceFrameAt(5, 0, thirty, thirty)).toBe(5);
    expect(frameCount(5, thirty)).toBe(150);
    expect(frameCount(1, film)).toBe(24);
  });

  it('tries the picked video codec, or every one the format takes', () => {
    expect(videoCodecs({ format: 'mp4', codec: 'auto' })).toEqual(['avc', 'hevc', 'vp9', 'av1']);
    expect(videoCodecs({ format: 'mp4', codec: 'hevc' })).toEqual(['hevc']);
    // A codec the format can't hold falls back to the format's own.
    expect(videoCodecs({ format: 'webm', codec: 'avc' })).toEqual(['vp9', 'av1', 'vp8']);
    expect(videoCodecs({ format: 'wav', codec: 'auto' })).toEqual([]);
  });

  it('names the file after the sequence', () => {
    expect(exportName('Sequence 01', 'mp4')).toBe('Sequence 01.mp4');
    expect(exportName('Cut: final/v2', 'webm')).toBe('Cut- final-v2.webm');
    expect(exportName('  ', 'wav')).toBe('Sequence.wav');
  });
});
