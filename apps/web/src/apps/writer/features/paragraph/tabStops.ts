import type { ParaProps, TabAlign, TabLeader, TabStop } from '../../shared/model/types';

/** Where a tab takes the text, in points from the left margin. */
export interface ReachedStop {
  pos: number;
  align: Exclude<TabAlign, 'bar'>;
  leader: TabLeader;
}

/** Closer than this, text is already at a stop and goes on to the next. */
const EPSILON = 0.5;

/**
 * The stop a tab at `x` (points from the left margin) jumps to, as Word
 * finds it: the next of the paragraph's own stops; the hanging indent,
 * which is a stop of its own; then the default stops, which only carry on
 * past the last stop set. Bar tabs draw a line and stop nothing.
 */
export function nextStop(x: number, para: ParaProps, defaultTab: number): ReachedStop {
  const stops = (para.tabs ?? []).filter(
    (stop): stop is TabStop & { align: ReachedStop['align'] } =>
      !stop.clear && stop.align !== 'bar',
  );
  const set = stops.find((stop) => stop.pos > x + EPSILON);
  const indent = para.indentLeft ?? 0;
  const hanging = (para.indentFirst ?? 0) < 0 && indent > x + EPSILON;
  if (hanging && (!set || indent < set.pos)) return { pos: indent, align: 'left', leader: 'none' };
  if (set) return { pos: set.pos, align: set.align, leader: set.leader };
  const last = stops.at(-1)?.pos ?? 0;
  const from = Math.max(x, last);
  const step = defaultTab > 0 ? defaultTab : 36;
  return {
    pos: (Math.floor((from + EPSILON) / step) + 1) * step,
    align: 'left',
    leader: 'none',
  };
}

/**
 * How wide a tab draws, given where it starts and the text after it up to
 * the next tab: a right stop ends that text at the stop, a centred one
 * centres it there, a decimal one lines its decimal point up with it.
 * `before` is the width of the text before its decimal point.
 */
export function tabWidth(
  x: number,
  stop: ReachedStop,
  after: { width: number; before: number },
): number {
  const room = stop.pos - x;
  const used =
    stop.align === 'right'
      ? after.width
      : stop.align === 'center'
        ? after.width / 2
        : stop.align === 'decimal'
          ? after.before
          : 0;
  return Math.max(0, room - used);
}
