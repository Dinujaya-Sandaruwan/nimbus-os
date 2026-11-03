import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { releaseAudio, useAudioBoost } from './useAudioBoost';
import { needsAudioGraph } from './sound';

/** A node that remembers where it goes. */
class FakeNode {
  outputs: FakeNode[] = [];
  connect(to: FakeNode) {
    this.outputs.push(to);
    return to;
  }
  disconnect() {
    this.outputs = [];
  }
}

const param = () => ({ value: 0 });

let contexts: FakeContext[] = [];

class FakeContext {
  destination = new FakeNode();
  source = new FakeNode();
  filter = Object.assign(new FakeNode(), {
    type: '',
    frequency: param(),
    Q: param(),
    gain: param(),
  });
  compressor = Object.assign(new FakeNode(), {
    threshold: param(),
    knee: param(),
    ratio: param(),
    attack: param(),
    release: param(),
  });
  gainNode = Object.assign(new FakeNode(), { gain: param() });
  sources = 0;
  constructor() {
    contexts.push(this);
  }
  createBiquadFilter = () => this.filter;
  createDynamicsCompressor = () => this.compressor;
  createGain = () => this.gainNode;
  createMediaElementSource = () => {
    this.sources += 1;
    return this.source;
  };
  resume = () => Promise.resolve();
  close = () => Promise.resolve();
}

describe('needsAudioGraph', () => {
  it('keeps normal sound at up to 100% off Web Audio', () => {
    expect(needsAudioGraph(1, 'normal')).toBe(false);
    expect(needsAudioGraph(1.2, 'normal')).toBe(true);
    expect(needsAudioGraph(1, 'voices')).toBe(true);
    expect(needsAudioGraph(0.5, 'night')).toBe(true);
  });
});

describe('useAudioBoost', () => {
  const video = document.createElement('video');

  beforeEach(() => {
    contexts = [];
    vi.stubGlobal('AudioContext', FakeContext);
  });

  afterEach(() => {
    releaseAudio(video);
    vi.unstubAllGlobals();
  });

  it('makes no graph at normal, however often it runs', () => {
    const { rerender } = renderHook(({ volume }) => useAudioBoost(video, volume, false, 'normal'), {
      initialProps: { volume: 1 },
    });
    rerender({ volume: 0.5 });
    expect(contexts).toHaveLength(0);
    expect(video.volume).toBe(0.5);
  });

  it('routes the sound through each preset on one source', () => {
    const { rerender } = renderHook(
      ({ preset }: { preset: 'normal' | 'voices' | 'night' }) =>
        useAudioBoost(video, 1, false, preset),
      { initialProps: { preset: 'voices' } },
    );
    const [context] = contexts;
    if (!context) throw new Error('No graph was made');
    expect(context.source.outputs).toEqual([context.filter]);
    expect(context.filter.outputs).toEqual([context.gainNode]);

    rerender({ preset: 'night' });
    expect(context.source.outputs).toEqual([context.compressor]);
    expect(context.compressor.outputs).toEqual([context.gainNode]);
    expect(context.filter.outputs).toEqual([]);

    rerender({ preset: 'normal' });
    expect(context.source.outputs).toEqual([context.gainNode]);
    expect(contexts).toHaveLength(1);
    expect(context.sources).toBe(1);
  });
});
