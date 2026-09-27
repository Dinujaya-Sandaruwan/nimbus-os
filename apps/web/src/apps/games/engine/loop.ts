/**
 * A fixed-step game loop: the game updates at a steady rate however fast
 * the display refreshes, so its physics behave the same everywhere, and
 * draws once per display frame.
 */
export interface LoopCallbacks {
  /** Advances the game by `dt` seconds (always the loop's step). */
  update: (dt: number) => void;
  /** Draws the game; `alpha` (0–1) is how far into the next step it is. */
  render: (alpha: number) => void;
}

/** More catch-up updates than this in one frame means the game fell behind. */
const MAX_STEPS = 8;

/** Starts the loop; returns a function that stops it. */
export function startLoop(step: number, callbacks: LoopCallbacks): () => void {
  let last = 0;
  let pending = 0;
  let frame = 0;
  const tick = (now: number) => {
    // After a stall skip ahead instead of running a burst of updates.
    pending += Math.min(0.25, (now - last) / 1000);
    last = now;
    let steps = 0;
    while (pending >= step && steps < MAX_STEPS) {
      callbacks.update(step);
      pending -= step;
      steps++;
    }
    if (steps === MAX_STEPS) pending = 0;
    callbacks.render(pending / step);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame((now) => {
    last = now;
    tick(now);
  });
  return () => cancelAnimationFrame(frame);
}
