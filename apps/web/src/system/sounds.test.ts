import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSettingsStore } from '@/stores/settings';

import { playSound } from './sounds';

/** Counts oscillators and noise sources started through a fake context. */
class FakeContext {
  static started = 0;
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  resume = () => Promise.resolve();
  private node() {
    const param = {
      value: 0,
      setValueAtTime: () => undefined,
      exponentialRampToValueAtTime: () => undefined,
    };
    const node = {
      gain: param,
      frequency: param,
      Q: param,
      type: '',
      buffer: null as unknown,
      connect: () => node,
      start: () => {
        FakeContext.started++;
      },
      stop: () => undefined,
    };
    return node;
  }
  createGain = () => this.node();
  createOscillator = () => this.node();
  createBiquadFilter = () => this.node();
  createBufferSource = () => this.node();
  createBuffer = (_channels: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
  });
}

beforeEach(() => {
  FakeContext.started = 0;
  vi.stubGlobal('AudioContext', FakeContext);
  useSettingsStore.setState({ volume: 0.5, muted: false, soundEffects: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('playSound', () => {
  it('plays alert sounds and effects', () => {
    playSound('chime');
    playSound('trash');
    expect(FakeContext.started).toBeGreaterThanOrEqual(3);
  });

  it('stays silent when muted or at zero volume', () => {
    useSettingsStore.setState({ muted: true });
    playSound('chime');
    useSettingsStore.setState({ muted: false, volume: 0 });
    playSound('chime');
    expect(FakeContext.started).toBe(0);
  });

  it('skips effects when they are turned off, unless previewing', () => {
    useSettingsStore.setState({ soundEffects: false });
    playSound('trash');
    expect(FakeContext.started).toBe(0);
    playSound('trash', { preview: true });
    expect(FakeContext.started).toBe(1);
    // Alert sounds are not effects.
    playSound('pop');
    expect(FakeContext.started).toBe(2);
  });
});
