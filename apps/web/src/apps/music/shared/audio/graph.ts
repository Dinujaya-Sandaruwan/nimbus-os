/**
 * The Web Audio graph for local files: two decks, so one song can fade into the
 * next, then the equalizer, an analyser for the visualizer and the master
 * volume. Created on first use, because browsers only let sound start after a
 * click. Only same-origin audio may go through it; everything Music plays this
 * way is a blob URL read from the guest's disk.
 */
import { EQ_BANDS, useMusicStore, type EqSettings } from '../store';

export const EQ_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export interface AudioDeckNode {
  /** How loud this deck is, 0 to 1. */
  gain: GainNode;
}

export interface AudioGraph {
  context: AudioContext;
  /** Connects an element and returns its fader. An element can only connect once. */
  connect: (element: HTMLMediaElement) => GainNode;
  setMaster: (volume: number) => void;
  setEq: (eq: EqSettings) => void;
  analyser: AnalyserNode;
}

let shared: AudioGraph | null = null;

const dbToGain = (db: number) => Math.pow(10, db / 20);

function build(context: AudioContext): AudioGraph {
  const input = context.createGain();
  const filters = EQ_FREQUENCIES.map((frequency, i) => {
    const filter = context.createBiquadFilter();
    filter.type = i === 0 ? 'lowshelf' : i === EQ_BANDS - 1 ? 'highshelf' : 'peaking';
    filter.frequency.value = frequency;
    filter.Q.value = 1.1;
    return filter;
  });
  const preamp = context.createGain();
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.8;
  const master = context.createGain();

  let previous: AudioNode = input;
  for (const filter of filters) {
    previous.connect(filter);
    previous = filter;
  }
  previous.connect(preamp);
  preamp.connect(analyser);
  analyser.connect(master);
  master.connect(context.destination);

  return {
    context,
    analyser,
    connect: (element) => {
      const source = context.createMediaElementSource(element);
      const gain = context.createGain();
      source.connect(gain);
      gain.connect(input);
      return gain;
    },
    setMaster: (volume) => {
      master.gain.setTargetAtTime(volume, context.currentTime, 0.015);
    },
    setEq: (eq) => {
      filters.forEach((filter, i) => {
        const db = eq.enabled ? (eq.bands[i] ?? 0) : 0;
        filter.gain.setTargetAtTime(db, context.currentTime, 0.02);
      });
      preamp.gain.setTargetAtTime(eq.enabled ? dbToGain(eq.preamp) : 1, context.currentTime, 0.02);
    },
  };
}

/** The graph, built on first call; null where the browser has no Web Audio. */
export function audioGraph(): AudioGraph | null {
  if (shared) return shared;
  if (typeof AudioContext === 'undefined') return null;
  shared = build(new AudioContext());
  shared.setEq(useMusicStore.getState().eq);
  return shared;
}

/** The graph if something has already started it, for read-only users. */
export const existingAudioGraph = (): AudioGraph | null => shared;

// The equalizer follows the settings from wherever they're changed.
useMusicStore.subscribe((state, before) => {
  if (state.eq !== before.eq) shared?.setEq(state.eq);
});
