const MARGIN = 6;

/** Where a menu opened at `y` goes so that all of it is on a screen that tall. */
export function fitTop(y: number, height: number, screen: number): number {
  return Math.max(MARGIN, Math.min(y, screen - height - MARGIN));
}
