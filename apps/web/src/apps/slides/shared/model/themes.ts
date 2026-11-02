/**
 * The looks a presentation can take: a theme's colours and fonts with a
 * background and a few shapes on the slide master. The Design tab and the
 * start page's templates both draw from these.
 */
import { OFFICE_THEME } from '@/components/office/theme';

import { newId } from './ids';
import { reflowDeck } from './resolve';
import type {
  ClrMap,
  Deck,
  Fill,
  Layout,
  Master,
  ShapeElement,
  SlideElement,
  Theme,
} from './types';

export interface ThemeDef {
  id: string;
  name: string;
  theme: Theme;
  clrMap?: ClrMap;
  bg?: Fill;
  /** Shapes behind everything on every slide. */
  decor?: (size: { w: number; h: number }) => SlideElement[];
  /** Shapes on the title and section layouts as well as or instead of the master's. */
  titleDecor?: (size: { w: number; h: number }) => SlideElement[];
}

const LIGHT: ClrMap = { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' };
const DARK: ClrMap = { bg1: 'dk1', tx1: 'lt1', bg2: 'dk2', tx2: 'lt2' };

function rect(
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  extra: Partial<ShapeElement> = {},
): ShapeElement {
  return {
    id: newId(),
    kind: 'shape',
    name,
    x,
    y,
    w,
    h,
    geom: { prst: 'rect' },
    fill: { type: 'solid', color },
    ...extra,
  };
}

function theme(
  name: string,
  major: string,
  minor: string,
  dk1: string,
  lt1: string,
  dk2: string,
  lt2: string,
  accents: [string, string, string, string, string, string],
  hlink = accents[0],
): Theme {
  const [accent1, accent2, accent3, accent4, accent5, accent6] = accents;
  return {
    name,
    fonts: { major, minor },
    colors: {
      dk1,
      lt1,
      dk2,
      lt2,
      accent1,
      accent2,
      accent3,
      accent4,
      accent5,
      accent6,
      hlink,
      folHlink: accent4,
    },
  };
}

export const THEMES: ThemeDef[] = [
  { id: 'office', name: 'Office', theme: OFFICE_THEME },
  {
    id: 'slate',
    name: 'Slate',
    theme: theme('Slate', 'Arial', 'Calibri', '#14213d', '#ffffff', '#1f3a5f', '#eef2f7', [
      '#2a6fdb',
      '#00a6a6',
      '#f4a259',
      '#e4572e',
      '#76b041',
      '#6a4c93',
    ]),
    decor: ({ w }) => [rect('Top Band', 0, 0, w, 10, 'accent1')],
    titleDecor: ({ h }) => [rect('Side Band', 0, 0, 28, h, 'accent1')],
  },
  {
    id: 'midnight',
    name: 'Midnight',
    theme: theme('Midnight', 'Arial', 'Arial', '#0f1424', '#f4f6fb', '#1d2540', '#c9d1e6', [
      '#6c8cff',
      '#3fd0c9',
      '#ffb454',
      '#ff6b81',
      '#a78bfa',
      '#7bd88f',
    ]),
    clrMap: DARK,
    bg: {
      type: 'gradient',
      angle: 60,
      stops: [
        { pos: 0, color: 'background1' },
        { pos: 1, color: 'background2' },
      ],
    },
    decor: ({ w, h }) => [
      rect('Foot Line', 66, h - 28, w - 132, 1, 'accent1', {
        fill: { type: 'solid', color: 'accent1', alpha: 0.5 },
      }),
    ],
  },
  {
    id: 'ember',
    name: 'Ember',
    theme: theme('Ember', 'Cambria', 'Calibri', '#2b1d17', '#fffaf5', '#7a2e12', '#fbeadd', [
      '#d9480f',
      '#f08c00',
      '#a61e4d',
      '#5c940d',
      '#1864ab',
      '#6741d9',
    ]),
    bg: { type: 'solid', color: 'background1' },
    decor: ({ w, h }) => [rect('Corner', w - 120, h - 16, 120, 16, 'accent1')],
    titleDecor: ({ w }) => [rect('Title Band', 0, 0, w, 44, 'accent1')],
  },
  {
    id: 'forest',
    name: 'Forest',
    theme: theme('Forest', 'Cambria', 'Arial', '#14281d', '#fbfdf9', '#1f4d36', '#e7f0e6', [
      '#2f7d4f',
      '#a3b18a',
      '#c98a2b',
      '#577590',
      '#b5533c',
      '#7a5c99',
    ]),
    decor: ({ h }) => [rect('Left Rule', 40, 40, 3, h - 80, 'accent1')],
  },
  {
    id: 'plum',
    name: 'Plum',
    theme: theme('Plum', 'Arial', 'Calibri', '#1e1029', '#fdfaff', '#4a1f6e', '#f2e9f8', [
      '#7b2cbf',
      '#e0529c',
      '#3a86ff',
      '#ff9e00',
      '#2ec4b6',
      '#6a994e',
    ]),
    decor: ({ w, h }) => [
      {
        ...rect('Circle', w - 96, -48, 144, 144, 'accent1', {
          fill: { type: 'solid', color: 'accent1', alpha: 0.14 },
        }),
        geom: { prst: 'ellipse' },
      },
      {
        ...rect('Small Circle', -36, h - 60, 96, 96, 'accent2', {
          fill: { type: 'solid', color: 'accent2', alpha: 0.14 },
        }),
        geom: { prst: 'ellipse' },
      },
    ],
  },
  {
    id: 'charcoal',
    name: 'Charcoal',
    theme: theme('Charcoal', 'Arial', 'Calibri', '#17181c', '#ffffff', '#2a2c33', '#d6d8de', [
      '#ffd166',
      '#06d6a0',
      '#ef476f',
      '#118ab2',
      '#f78c6b',
      '#c77dff',
    ]),
    clrMap: DARK,
    bg: { type: 'solid', color: 'background1' },
    decor: ({ h }) => [rect('Bar', 0, h - 8, 180, 8, 'accent1')],
  },
  {
    id: 'paper',
    name: 'Paper',
    theme: theme('Paper', 'Cambria', 'Cambria', '#22201c', '#faf7f0', '#5a5344', '#ece6d8', [
      '#8c5e2a',
      '#3f6c51',
      '#a23e48',
      '#35618c',
      '#b08f26',
      '#6b5b95',
    ]),
    decor: ({ w, h }) => [rect('Foot Rule', 66, h - 34, w - 132, 0.75, 'text2')],
  },
];

export function themeById(id: string): ThemeDef {
  const found = THEMES.find((each) => each.id === id) ?? THEMES[0];
  if (!found) throw new Error('There are no themes.');
  return found;
}

/** Whether a layout is one the title decor goes on. */
const isTitleLayout = (layout: Layout) => layout.type === 'title' || layout.type === 'secHead';

/** A deck in a new look: its text and layouts stay, the master's look is replaced. */
export function applyThemeDef(deck: Deck, def: ThemeDef, masterId?: string): Deck {
  const target = masterId ?? deck.masters[0]?.id;
  const masters = deck.masters.map((master): Master => {
    if (master.id !== target) return master;
    return {
      ...master,
      name: def.name,
      theme: def.theme,
      clrMap: def.clrMap ?? LIGHT,
      bg: def.bg ?? { type: 'solid', color: 'background1' },
      elements: [
        ...(def.decor?.(deck.size) ?? []),
        ...master.elements.filter((element) => element.ph),
      ],
    };
  });
  const layouts = deck.layouts.map((layout): Layout => {
    if (layout.masterId !== target) return layout;
    const others = layout.elements.filter((element) => element.ph);
    if (!def.titleDecor || !isTitleLayout(layout)) {
      const { showMasterShapes: _hidden, ...rest } = layout;
      return { ...rest, elements: others };
    }
    return {
      ...layout,
      showMasterShapes: false,
      elements: [...def.titleDecor(deck.size), ...others],
    };
  });
  return reflowDeck({ ...deck, masters, layouts });
}

/** A deck with just its theme's colours or fonts changed. */
export function withTheme(deck: Deck, masterId: string, change: (theme: Theme) => Theme): Deck {
  return {
    ...deck,
    masters: deck.masters.map((master) =>
      master.id === masterId ? { ...master, theme: change(master.theme) } : master,
    ),
  };
}

export const COLOR_SETS: { name: string; colors: Theme['colors'] }[] = THEMES.map((def) => ({
  name: def.name,
  colors: def.theme.colors,
}));

export const FONT_SETS: { name: string; major: string; minor: string }[] = [
  { name: 'Office', major: 'Calibri Light', minor: 'Calibri' },
  { name: 'Arial', major: 'Arial', minor: 'Arial' },
  { name: 'Times', major: 'Times New Roman', minor: 'Times New Roman' },
  { name: 'Cambria and Calibri', major: 'Cambria', minor: 'Calibri' },
  { name: 'Georgia', major: 'Georgia', minor: 'Georgia' },
  { name: 'Arial and Calibri', major: 'Arial', minor: 'Calibri' },
];
