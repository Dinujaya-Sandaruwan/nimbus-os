/** A slide's animations in the order a show plays them, click by click. */
import type { Animation, AnimationEffect, Deck, Direction } from '../../shared/model/types';

export interface Play {
  target: string;
  effect: AnimationEffect;
  dir?: Direction;
  duration: number;
  /** Seconds after its click that it starts. */
  delay: number;
}

export interface Sequence {
  /** What plays on its own as the slide arrives, before any click. */
  auto: Play[];
  /** One list of plays per click. */
  steps: Play[][];
}

export function sequenceOf(animations: readonly Animation[] | undefined): Sequence {
  const auto: Play[] = [];
  const steps: Play[][] = [];
  let current = auto;
  /** When the one before starts and when it ends, counted from the click. */
  let start = 0;
  let end = 0;
  for (const animation of animations ?? []) {
    if (animation.trigger === 'click') {
      current = [];
      steps.push(current);
      start = 0;
      end = 0;
    } else if (animation.trigger === 'after') {
      start = end;
    }
    const delay = start + animation.delay;
    current.push({
      target: animation.target,
      effect: animation.effect,
      ...(animation.dir ? { dir: animation.dir } : {}),
      duration: animation.duration,
      delay,
    });
    end = Math.max(end, delay + animation.duration);
  }
  return { auto, steps };
}

/** The step at which each element comes in. */
export function stepOfTargets(sequence: Sequence): Map<string, number> {
  const steps = new Map<string, number>();
  sequence.steps.forEach((plays, index) => {
    for (const play of plays) {
      if (!steps.has(play.target)) steps.set(play.target, index + 1);
    }
  });
  return steps;
}

/** How long a list of plays lasts, in seconds. */
export function lengthOf(plays: readonly Play[]): number {
  return plays.reduce((longest, play) => Math.max(longest, play.delay + play.duration), 0);
}

/**
 * The slides a show goes through, as indexes into the deck: hidden ones are
 * skipped, unless the show was started on one.
 */
export function playOrder(deck: Pick<Deck, 'slides'>, from: number): number[] {
  return deck.slides.flatMap((slide, index) => (!slide.hidden || index === from ? [index] : []));
}
