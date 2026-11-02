/** The ways a transition or animation can come from, in the words PowerPoint uses. */
import type { Direction } from '../model/types';

/** The direction of travel that comes from each side, as in the file format. */
export const FROM_SIDE: { dir: Direction; label: string }[] = [
  { dir: 'u', label: 'From Bottom' },
  { dir: 'r', label: 'From Left' },
  { dir: 'l', label: 'From Right' },
  { dir: 'd', label: 'From Top' },
];
