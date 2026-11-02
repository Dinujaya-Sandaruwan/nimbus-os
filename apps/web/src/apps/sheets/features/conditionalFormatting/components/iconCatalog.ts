import type { CfIcon, IconSetName } from '../../../shared/model/conditionalFormat';

/**
 * What each of Excel's icons looks like and is called, lowest values'
 * icon first in each set, as the Edit Formatting Rule dialog lists them.
 */

export type IconGlyph =
  | { kind: 'arrow'; angle: number; color: string }
  | { kind: 'flag' | 'circle' | 'light' | 'diamond' | 'warning'; color: string }
  | { kind: 'cross' | 'bang' | 'check'; color: string; ringed: boolean }
  | { kind: 'bars' | 'quarters' | 'boxes'; filled: number }
  | { kind: 'star'; filled: number }
  | { kind: 'triangle'; up: boolean; color: string }
  | { kind: 'dash'; color: string };

export interface IconInfo {
  glyph: IconGlyph;
  label: string;
}

export const RED = '#E0464E';
export const YELLOW = '#F2B634';
export const GREEN = '#33A853';
export const GRAY = '#7F7F7F';
const BLACK = '#262626';
const PINK = '#F3A6A6';

const arrow = (angle: number, color: string, label: string): IconInfo => ({
  glyph: { kind: 'arrow', angle, color },
  label,
});
const shape = (
  kind: 'flag' | 'circle' | 'light' | 'diamond' | 'warning',
  color: string,
  label: string,
): IconInfo => ({ glyph: { kind, color }, label });
const symbol = (
  kind: 'cross' | 'bang' | 'check',
  color: string,
  ringed: boolean,
  label: string,
): IconInfo => ({ glyph: { kind, color, ringed }, label });
const level = (kind: 'bars' | 'quarters' | 'boxes', filled: number, label: string): IconInfo => ({
  glyph: { kind, filled },
  label,
});

const colourArrows = (count: 3 | 4 | 5, gray: boolean): IconInfo[] => {
  const tone = (color: string) => (gray ? GRAY : color);
  const prefix = (name: string) => (gray ? 'Gray' : name);
  const all = [
    arrow(180, tone(RED), `${prefix('Red')} Down Arrow`),
    arrow(135, tone(YELLOW), `${prefix('Yellow')} Down-Inclined Arrow`),
    arrow(90, tone(YELLOW), `${prefix('Yellow')} Side Arrow`),
    arrow(45, tone(YELLOW), `${prefix('Yellow')} Up-Inclined Arrow`),
    arrow(0, tone(GREEN), `${prefix('Green')} Up Arrow`),
  ];
  if (count === 5) return all;
  if (count === 4) return [all[0], all[1], all[3], all[4]] as IconInfo[];
  return [all[0], all[2], all[4]] as IconInfo[];
};

export const ICONS: Record<IconSetName, IconInfo[]> = {
  '3Arrows': colourArrows(3, false),
  '3ArrowsGray': colourArrows(3, true),
  '3Flags': [
    shape('flag', RED, 'Red Flag'),
    shape('flag', YELLOW, 'Yellow Flag'),
    shape('flag', GREEN, 'Green Flag'),
  ],
  '3TrafficLights1': [
    shape('circle', RED, 'Red Circle'),
    shape('circle', YELLOW, 'Yellow Circle'),
    shape('circle', GREEN, 'Green Circle'),
  ],
  '3TrafficLights2': [
    shape('light', RED, 'Red Traffic Light'),
    shape('light', YELLOW, 'Yellow Traffic Light'),
    shape('light', GREEN, 'Green Traffic Light'),
  ],
  '3Signs': [
    shape('diamond', RED, 'Red Diamond'),
    shape('warning', YELLOW, 'Yellow Triangle'),
    shape('circle', GREEN, 'Green Circle'),
  ],
  '3Symbols': [
    symbol('cross', RED, true, 'Red Cross Symbol'),
    symbol('bang', YELLOW, true, 'Yellow Exclamation Symbol'),
    symbol('check', GREEN, true, 'Green Check Symbol'),
  ],
  '3Symbols2': [
    symbol('cross', RED, false, 'Red Cross'),
    symbol('bang', YELLOW, false, 'Yellow Exclamation'),
    symbol('check', GREEN, false, 'Green Check'),
  ],
  '4Arrows': colourArrows(4, false),
  '4ArrowsGray': colourArrows(4, true),
  '4RedToBlack': [
    shape('circle', BLACK, 'Black Circle'),
    shape('circle', GRAY, 'Gray Circle'),
    shape('circle', PINK, 'Pink Circle'),
    shape('circle', RED, 'Red Circle'),
  ],
  '4Rating': [1, 2, 3, 4].map((n) =>
    level('bars', n, `Signal Meter With ${String(n)} Filled Bar${n > 1 ? 's' : ''}`),
  ),
  '4TrafficLights': [
    shape('circle', BLACK, 'Black Circle'),
    shape('circle', RED, 'Red Circle'),
    shape('circle', YELLOW, 'Yellow Circle'),
    shape('circle', GREEN, 'Green Circle'),
  ],
  '5Arrows': colourArrows(5, false),
  '5ArrowsGray': colourArrows(5, true),
  '5Rating': [0, 1, 2, 3, 4].map((n) =>
    level(
      'bars',
      n,
      n === 0
        ? 'Signal Meter With No Filled Bars'
        : `Signal Meter With ${String(n)} Filled Bar${n > 1 ? 's' : ''}`,
    ),
  ),
  '5Quarters': [
    level('quarters', 0, 'White Circle (All White Quarters)'),
    level('quarters', 1, 'Circle with Three White Quarters'),
    level('quarters', 2, 'Circle with Two White Quarters'),
    level('quarters', 3, 'Circle with One White Quarter'),
    level('quarters', 4, 'Black Circle'),
  ],
  '3Stars': [
    { glyph: { kind: 'star', filled: 0 }, label: 'Silver Star' },
    { glyph: { kind: 'star', filled: 0.5 }, label: 'Half Gold Star' },
    { glyph: { kind: 'star', filled: 1 }, label: 'Gold Star' },
  ],
  '3Triangles': [
    { glyph: { kind: 'triangle', up: false, color: RED }, label: 'Red Down Triangle' },
    { glyph: { kind: 'dash', color: YELLOW }, label: 'Yellow Dash' },
    { glyph: { kind: 'triangle', up: true, color: GREEN }, label: 'Green Up Triangle' },
  ],
  '5Boxes': [0, 1, 2, 3, 4].map((n) =>
    level(
      'boxes',
      n,
      n === 0
        ? 'Zero Filled Boxes'
        : `${['One', 'Two', 'Three', 'Four'][n - 1] ?? ''} Filled Box${n > 1 ? 'es' : ''}`,
    ),
  ),
};

/** An icon's look and name, or undefined for one a set doesn't have. */
export function iconInfo(icon: CfIcon): IconInfo | undefined {
  return ICONS[icon.set][icon.index];
}

/** The gallery's groups of icon sets, as Excel's Icon Sets menu shows them. */
export const ICON_SET_GROUPS: readonly { title: string; sets: readonly [IconSetName, string][] }[] =
  [
    {
      title: 'Directional',
      sets: [
        ['3Arrows', '3 Arrows (Colored)'],
        ['3ArrowsGray', '3 Arrows (Gray)'],
        ['3Triangles', '3 Triangles'],
        ['4Arrows', '4 Arrows (Colored)'],
        ['4ArrowsGray', '4 Arrows (Gray)'],
        ['5Arrows', '5 Arrows (Colored)'],
        ['5ArrowsGray', '5 Arrows (Gray)'],
      ],
    },
    {
      title: 'Shapes',
      sets: [
        ['3TrafficLights1', '3 Traffic Lights (Unrimmed)'],
        ['3TrafficLights2', '3 Traffic Lights (Rimmed)'],
        ['3Signs', '3 Signs'],
        ['4TrafficLights', '4 Traffic Lights'],
        ['4RedToBlack', 'Red To Black'],
      ],
    },
    {
      title: 'Indicators',
      sets: [
        ['3Symbols', '3 Symbols (Circled)'],
        ['3Symbols2', '3 Symbols (Uncircled)'],
        ['3Flags', '3 Flags'],
      ],
    },
    {
      title: 'Ratings',
      sets: [
        ['3Stars', '3 Stars'],
        ['4Rating', '4 Ratings'],
        ['5Quarters', '5 Quarters'],
        ['5Rating', '5 Ratings'],
        ['5Boxes', '5 Boxes'],
      ],
    },
  ];
