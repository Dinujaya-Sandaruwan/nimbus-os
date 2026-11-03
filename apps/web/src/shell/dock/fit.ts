/** Reach of the magnification in px. Icons further from the pointer stay at rest. */
export const MAGNIFY_RANGE = 150;

/** Below this an icon is too small to recognise, so a very narrow dock may overrun. */
const SMALLEST_ICON = 24;
/** Gap between dock items, from Dock.module.css. */
const GAP = 4;
/** Padding and border at both ends of the panel, and the separator with its margins. */
const CHROME = 18 + 11;

export interface DockFit {
  /** Icons in the dock, the Trash included. */
  count: number;
  /** The icon size chosen in Settings. */
  size: number;
  /** The size under the pointer. Equal to `size` when magnification is off. */
  magnifiedSize: number;
  /** Screen length available to the panel, in px. */
  room: number;
}

/** Longest the panel gets: at rest, plus what icons near the pointer add to it. */
function dockLength(count: number, size: number, scale: number): number {
  const atRest = count * (size + GAP) + CHROME;
  // The size curve averages half its height over twice its range, so across the
  // icons in reach it adds one range's worth of growth per icon pitch.
  const growth = ((scale - 1) * size * MAGNIFY_RANGE) / (size + GAP);
  return atRest + growth;
}

/**
 * The icon size that keeps the whole dock on screen, never above the chosen one.
 * The magnified size shrinks by the same ratio, so the effect keeps its proportions.
 */
export function fitDock({ count, size, magnifiedSize, room }: DockFit) {
  const scale = magnifiedSize / size;
  let fitted = size;
  while (fitted > SMALLEST_ICON && dockLength(count, fitted, scale) > room) fitted -= 1;
  return { size: fitted, magnifiedSize: Math.round(fitted * scale) };
}
