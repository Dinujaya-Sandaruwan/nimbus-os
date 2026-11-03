/** Space kept between a stack of lines and the edge of the picture or the window. */
const GAP = 8;

/** Rows a line is planned for, so that where lines go doesn't change with each thing said. */
const PLANNED_ROWS = 2;

/** The share of the first line's size that a second language gets. Matches the stylesheet. */
const SECOND_SHARE = 0.84;

/** A row's height in ems, with the padding kept around it for a box. Matches the stylesheet. */
const rowHeightOf = (language: string | null) => (language === 'si' ? 1.6 : 1.32) + 0.1;

/** A line's size in a window this tall. Matches the stylesheet. */
function fontSize(boxHeight: number, size: number, share: number): number {
  const scaled = Math.min(52, Math.max(15, boxHeight * 0.036));
  return Math.max(15 * size, scaled * size * share);
}

/** How tall a usual cue will be: two rows of each language, with this window and text size. */
export function plannedStack(
  boxHeight: number,
  size: number,
  language: string | null,
  second: { language: string | null } | null,
): number {
  const first = fontSize(boxHeight, size, 1) * rowHeightOf(language) * PLANNED_ROWS;
  if (!second) return first;
  const other = fontSize(boxHeight, size, SECOND_SHARE) * rowHeightOf(second.language);
  return first + other * PLANNED_ROWS;
}

interface Placing {
  boxHeight: number;
  /** How much of the window's height the picture takes. */
  pictureHeight: number;
  /** What the player's own controls need at the bottom, whether showing or not. */
  clearance: number;
  /** The Height setting: a share of the window to raise lines by. */
  raise: number;
  /** How tall the lines are, at their tallest allowance. */
  stack: number;
}

/**
 * How far up from the bottom of the window lines go. All of them sit in the black bar under the
 * picture if they fit there above the controls, otherwise all of them inside the picture, and
 * never across the edge. The controls don't come into it, so lines stay put as they come and go.
 */
export function subtitleBottom({
  boxHeight,
  pictureHeight,
  clearance,
  raise,
  stack,
}: Placing): number {
  const lift = raise * boxHeight;
  const bar = Math.max(0, (boxHeight - pictureHeight) / 2);
  if (clearance + lift + stack + GAP <= bar) return clearance + lift;
  const lowest = Math.max(clearance, bar + GAP);
  const highest = boxHeight - bar - stack - GAP;
  return Math.max(lowest, Math.min(lowest + lift, highest));
}
