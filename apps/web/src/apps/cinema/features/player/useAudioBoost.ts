import { useEffect } from 'react';

import { setSound } from './media';

interface Boost {
  context: AudioContext;
  gain: GainNode;
}

/** A media element can only ever be connected to Web Audio once, so the link is kept with it. */
const boosts = new WeakMap<HTMLVideoElement, Boost>();

function boostFor(video: HTMLVideoElement): Boost {
  const known = boosts.get(video);
  if (known) return known;
  const context = new AudioContext();
  const gain = context.createGain();
  context.createMediaElementSource(video).connect(gain);
  gain.connect(context.destination);
  const boost = { context, gain };
  boosts.set(video, boost);
  return boost;
}

/**
 * Sets a video's volume from 0 to 2. An element stops at 1, so anything louder goes
 * through a gain node, set up only once it's asked for: a quiet film's dialogue is the
 * usual reason, and most viewings never need it.
 */
export function useAudioBoost(video: HTMLVideoElement | null, volume: number, muted: boolean) {
  useEffect(() => {
    if (!video) return;
    setSound(video, volume, muted);
    if (volume > 1 || boosts.has(video)) {
      const { context, gain } = boostFor(video);
      gain.gain.value = Math.max(1, volume);
      void context.resume();
    }
  }, [video, volume, muted]);
}

/** Lets a video's sound go when the player is done with it. */
export function releaseAudio(video: HTMLVideoElement): void {
  void boosts.get(video)?.context.close();
  boosts.delete(video);
}
