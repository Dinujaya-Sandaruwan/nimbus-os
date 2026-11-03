/**
 * Finding black bars drawn into a film's frames. A wide film coded as 16:9 says nothing about them,
 * so the only way to know where its picture ends is to look at it.
 */

/** Below this brightness (0-255) a whole row counts as black. Video black isn't quite 0. */
const BLACK = 28;
/** A frame with nothing brighter than this is too dark to tell bars from a night scene. */
const TOO_DARK = 60;
/** Wider than a 2.76:1 film in a 16:9 frame, so something else is going on. */
const MOST = 0.2;
/** Bars this thin are the edge of the frame, not worth moving subtitles for. */
const LEAST = 0.02;

/**
 * The share of the height each bar takes in one frame of RGBA pixels, or null if this frame can't
 * say. Dark scenes can look like wider bars than the film has, so take the least of several.
 */
export function barsInFrame(
  pixels: ArrayLike<number>,
  width: number,
  height: number,
): number | null {
  const brightest = Array.from({ length: height }, (_, row) => {
    let most = 0;
    for (let column = 0; column < width; column++) {
      const at = (row * width + column) * 4;
      const luma =
        0.2126 * (pixels[at] ?? 0) +
        0.7152 * (pixels[at + 1] ?? 0) +
        0.0722 * (pixels[at + 2] ?? 0);
      if (luma > most) most = luma;
    }
    return most;
  });
  if (Math.max(...brightest) < TOO_DARK) return null;
  const top = brightest.findIndex((luma) => luma > BLACK);
  const bottom = brightest.toReversed().findIndex((luma) => luma > BLACK);
  const share = Math.min(top, bottom) / height;
  if (share > MOST) return null;
  return share < LEAST ? 0 : share;
}

/** What the frames so far say about a film's bars. */
export interface BarReading {
  least: number;
  agreeing: number;
  samples: number;
  /** The share to use, which only frames that agree can set. */
  trusted: number;
}

/** One row of the 180 sampled, so that the same bar twice counts as the same. */
const SAME = 0.006;
const AGREEING = 3;
const MOST_SAMPLES = 40;

/**
 * A still title card can look like bars for a few frames, so a thinner reading always overrides a
 * wider one, and it takes several frames in agreement to move subtitles at all.
 */
export function readBars(reading: BarReading | null, share: number): BarReading {
  const before = reading ?? { least: 1, agreeing: 0, samples: 0, trusted: 0 };
  const thinner = share < before.least - SAME;
  const same = !thinner && share <= before.least + SAME;
  const least = thinner ? share : before.least;
  const agreeing = thinner ? 1 : same ? before.agreeing + 1 : before.agreeing;
  return {
    least,
    agreeing,
    samples: before.samples + 1,
    trusted: agreeing >= AGREEING ? least : before.trusted,
  };
}

/** Nothing can get thinner than no bars at all, and a long film needn't be watched for ever. */
export const barsSettled = (reading: BarReading) =>
  reading.samples >= MOST_SAMPLES || (reading.agreeing >= AGREEING && reading.least === 0);
