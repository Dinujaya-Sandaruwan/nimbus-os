import { useEffect } from 'react';

import type { SoundPreset } from '../../shared/prefs';

import { setSound } from './media';
import { needsAudioGraph } from './sound';

interface Graph {
  context: AudioContext;
  /** Where the film's sound comes out, before it's shaped. */
  input: AudioNode;
  voices: BiquadFilterNode;
  night: DynamicsCompressorNode;
  gain: GainNode;
  preset: SoundPreset;
  wake: () => void;
}

/** A media element can only ever be connected to Web Audio once, so the link is kept with it. */
const graphs = new WeakMap<HTMLVideoElement, Graph>();

function route(graph: Graph, preset: SoundPreset) {
  const { input, voices, night, gain } = graph;
  input.disconnect();
  voices.disconnect();
  night.disconnect();
  const shaper = preset === 'voices' ? voices : preset === 'night' ? night : null;
  if (shaper) {
    input.connect(shaper);
    shaper.connect(gain);
  } else {
    input.connect(gain);
  }
  graph.preset = preset;
}

function graphFor(video: HTMLVideoElement): Graph {
  const known = graphs.get(video);
  if (known) return known;
  const context = new AudioContext();

  // Speech is carried in the middle of the range, so a lift there lifts it above the rest.
  const voices = context.createBiquadFilter();
  voices.type = 'peaking';
  voices.frequency.value = 2500;
  voices.Q.value = 0.9;
  voices.gain.value = 5;

  // Bangs brought down, whispers brought up: the browser adds back what's taken off the top.
  const night = context.createDynamicsCompressor();
  night.threshold.value = -24;
  night.knee.value = 24;
  night.ratio.value = 8;
  night.attack.value = 0.003;
  night.release.value = 0.25;

  const gain = context.createGain();
  gain.connect(context.destination);

  // A context made before the viewer pressed anything starts out suspended, and silent.
  const wake = () => void context.resume();
  video.addEventListener('play', wake);

  const graph: Graph = {
    context,
    input: context.createMediaElementSource(video),
    voices,
    night,
    gain,
    preset: 'normal',
    wake,
  };
  route(graph, 'normal');
  graphs.set(video, graph);
  return graph;
}

/**
 * Sets a video's sound. An element stops at a volume of 1 and has no way to shape what it plays,
 * so anything more goes through Web Audio, set up only once it's asked for: most viewings are at
 * 100% with nothing changed, and they never need it.
 */
export function useAudioBoost(
  video: HTMLVideoElement | null,
  volume: number,
  muted: boolean,
  preset: SoundPreset,
) {
  useEffect(() => {
    if (!video) return;
    setSound(video, volume, muted);
    if (needsAudioGraph(volume, preset) || graphs.has(video)) {
      const graph = graphFor(video);
      graph.gain.gain.value = Math.max(1, volume);
      if (graph.preset !== preset) route(graph, preset);
      void graph.context.resume();
    }
  }, [video, volume, muted, preset]);
}

/** Lets a video's sound go when the player is done with it. */
export function releaseAudio(video: HTMLVideoElement): void {
  const graph = graphs.get(video);
  if (!graph) return;
  video.removeEventListener('play', graph.wake);
  void graph.context.close();
  graphs.delete(video);
}
