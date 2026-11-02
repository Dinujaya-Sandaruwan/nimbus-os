/** Shadows and shape styles on offer. */
import type { Shadow } from '../../shared/model/types';

export const SHADOWS: { label: string; shadow: Shadow | undefined }[] = [
  { label: 'No Shadow', shadow: undefined },
  {
    label: 'Soft Below',
    shadow: { blur: 8, dist: 4, dir: 90, color: '#000000', alpha: 0.3 },
  },
  {
    label: 'Offset Right',
    shadow: { blur: 4, dist: 4, dir: 45, color: '#000000', alpha: 0.4 },
  },
  {
    label: 'Offset Left',
    shadow: { blur: 4, dist: 4, dir: 135, color: '#000000', alpha: 0.4 },
  },
  {
    label: 'Glow Around',
    shadow: { blur: 16, dist: 0, dir: 0, color: '#000000', alpha: 0.35 },
  },
];

export const ACCENTS = ['accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'] as const;

export const WEIGHTS = [0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];

export const DASHES = [
  ['solid', 'Solid'],
  ['sysDot', 'Round Dot'],
  ['sysDash', 'Square Dot'],
  ['dash', 'Dash'],
  ['dashDot', 'Dash Dot'],
  ['lgDash', 'Long Dash'],
] as const;

export const ARROWS = [
  ['none', 'None'],
  ['triangle', 'Arrow'],
  ['stealth', 'Stealth Arrow'],
  ['arrow', 'Open Arrow'],
  ['oval', 'Oval'],
  ['diamond', 'Diamond'],
] as const;
