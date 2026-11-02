/**
 * A new presentation's master and layouts, in PowerPoint's arrangement for
 * a 16:9 slide of 960 by 540 points.
 */
import { OFFICE_THEME } from '@/components/office/theme';

import { newId } from './ids';
import type {
  Deck,
  Layout,
  LevelStyle,
  Master,
  Para,
  ShapeElement,
  Slide,
  Theme,
  TextBody,
} from './types';

export const DEFAULT_SIZE = { w: 960, h: 540 };

export const para = (text: string, level = 0): Para => ({
  runs: [{ text }],
  ...(level ? { level } : {}),
});

export function textOf(paras: string | string[], extra: Partial<TextBody> = {}): TextBody {
  const list = typeof paras === 'string' ? [paras] : paras;
  return { body: {}, paras: list.map((text) => para(text)), ...extra };
}

export function emptyText(): TextBody {
  return { body: {}, paras: [{ runs: [] }] };
}

function placeholder(
  name: string,
  type: string,
  idx: number | undefined,
  box: [number, number, number, number],
  text: TextBody,
  ownBox = true,
): ShapeElement {
  const [x, y, w, h] = box;
  return {
    id: newId(),
    kind: 'shape',
    name,
    x,
    y,
    w,
    h,
    geom: { prst: 'rect' },
    ph: { type, ...(idx === undefined ? {} : { idx }) },
    text,
    ownBox,
  };
}

const levels = (make: (level: number) => LevelStyle): LevelStyle[] =>
  Array.from({ length: 9 }, (_, level) => make(level));

const BODY_SIZES = [28, 24, 20, 18, 18, 18, 18, 18, 18];

export function defaultTxStyles(): Master['txStyles'] {
  return {
    title: levels(() => ({
      align: 'l',
      lineSpacing: { pct: 90 },
      spaceBefore: { pct: 0 },
      font: '+mj-lt',
      size: 44,
      color: 'text1',
      bullet: { type: 'none' },
    })),
    body: levels((level) => ({
      align: 'l',
      marL: 18 + 36 * level,
      indent: -18,
      lineSpacing: { pct: 90 },
      spaceBefore: { pts: level === 0 ? 10 : 5 },
      font: '+mn-lt',
      size: BODY_SIZES[level] ?? 18,
      color: 'text1',
      bullet: { type: 'char', char: '•', font: 'Arial' },
    })),
    other: levels((level) => ({
      align: 'l',
      marL: 36 * level,
      font: '+mn-lt',
      size: 18,
      color: 'text1',
    })),
  };
}

export function defaultStyle(): LevelStyle[] {
  return levels((level) => ({
    align: 'l',
    marL: 36 * level,
    font: '+mn-lt',
    size: 18,
    color: 'text1',
  }));
}

const FOOT: Record<string, [number, number, number, number]> = {
  dt: [66, 500.5, 216, 28.75],
  ftr: [318, 500.5, 324, 28.75],
  sldNum: [678, 500.5, 216, 28.75],
};

function footText(align: 'l' | 'ctr' | 'r', paras: Para[] = [{ runs: [] }]): TextBody {
  return {
    body: { anchor: 'ctr' },
    list: [{ align, size: 12, color: 'text1+35' }],
    paras,
  };
}

function footers(masterLevel: boolean): ShapeElement[] {
  const own = masterLevel;
  return [
    placeholder(
      'Date Placeholder',
      'dt',
      masterLevel ? 2 : 10,
      FOOT.dt ?? [0, 0, 0, 0],
      footText('l'),
      own,
    ),
    placeholder(
      'Footer Placeholder',
      'ftr',
      masterLevel ? 3 : 11,
      FOOT.ftr ?? [0, 0, 0, 0],
      footText('ctr'),
      own,
    ),
    placeholder(
      'Slide Number Placeholder',
      'sldNum',
      masterLevel ? 4 : 12,
      FOOT.sldNum ?? [0, 0, 0, 0],
      footText('r', [{ runs: [{ text: '‹#›' }] }]),
      own,
    ),
  ];
}

const PROMPTS = [
  'Click to edit Master text styles',
  'Second level',
  'Third level',
  'Fourth level',
  'Fifth level',
];

const bodyPrompt = (): TextBody => ({
  body: {},
  paras: PROMPTS.map((text, level) => para(text, level)),
});

export function defaultMaster(theme: Theme = OFFICE_THEME): Master {
  return {
    id: newId('m'),
    name: theme.name,
    theme,
    clrMap: { bg1: 'lt1', tx1: 'dk1', bg2: 'lt2', tx2: 'dk2' },
    bg: { type: 'solid', color: 'background1' },
    txStyles: defaultTxStyles(),
    elements: [
      placeholder('Title Placeholder', 'title', undefined, [66, 28.75, 828, 104.4], {
        body: { anchor: 'ctr', autofit: 'shrink' },
        paras: [para('Click to edit Master title style')],
      }),
      placeholder('Text Placeholder', 'body', 1, [66, 143.75, 828, 342.6], {
        ...bodyPrompt(),
        body: { autofit: 'shrink' },
      }),
      ...footers(true),
    ],
  };
}

export const LAYOUT_NAMES = {
  title: 'Title Slide',
  obj: 'Title and Content',
  secHead: 'Section Header',
  twoObj: 'Two Content',
  titleOnly: 'Title Only',
  blank: 'Blank',
} as const;

export function defaultLayouts(masterId: string): Layout[] {
  const layout = (
    type: keyof typeof LAYOUT_NAMES,
    elements: ShapeElement[],
    withFooters = true,
  ): Layout => ({
    id: newId('l'),
    masterId,
    name: LAYOUT_NAMES[type],
    type,
    elements: withFooters ? [...elements, ...footers(false)] : elements,
  });
  return [
    layout('title', [
      placeholder('Title', 'ctrTitle', undefined, [120, 88.4, 720, 188], {
        body: { anchor: 'b' },
        list: [{ align: 'ctr', size: 60 }],
        paras: [para('Click to edit Master title style')],
      }),
      placeholder('Subtitle', 'subTitle', 1, [120, 283.6, 720, 130.4], {
        body: {},
        list: [
          { align: 'ctr', marL: 0, indent: 0, size: 24, bullet: { type: 'none' } },
          { align: 'ctr', marL: 36, indent: 0, size: 20, bullet: { type: 'none' } },
        ],
        paras: [para('Click to edit Master subtitle style')],
      }),
    ]),
    layout('obj', [
      placeholder(
        'Title',
        'title',
        undefined,
        [66, 28.75, 828, 104.4],
        textOf('Click to edit Master title style'),
        false,
      ),
      placeholder('Content Placeholder', 'obj', 1, [66, 143.75, 828, 342.6], bodyPrompt(), false),
    ]),
    layout('secHead', [
      placeholder('Title', 'title', undefined, [65.5, 134.6, 828, 224.6], {
        body: { anchor: 'b' },
        list: [{ size: 60 }],
        paras: [para('Click to edit Master title style')],
      }),
      placeholder('Text Placeholder', 'body', 1, [65.5, 361.4, 828, 118.1], {
        body: {},
        list: [{ marL: 0, indent: 0, size: 24, color: 'text1+35', bullet: { type: 'none' } }],
        paras: [para('Click to edit Master text styles')],
      }),
    ]),
    layout('twoObj', [
      placeholder(
        'Title',
        'title',
        undefined,
        [66, 28.75, 828, 104.4],
        textOf('Click to edit Master title style'),
        false,
      ),
      placeholder('Content Placeholder', 'obj', 1, [66, 143.75, 408, 342.6], bodyPrompt()),
      placeholder('Content Placeholder', 'obj', 2, [486, 143.75, 408, 342.6], bodyPrompt()),
    ]),
    layout('titleOnly', [
      placeholder(
        'Title',
        'title',
        undefined,
        [66, 28.75, 828, 104.4],
        textOf('Click to edit Master title style'),
        false,
      ),
    ]),
    layout('blank', []),
  ];
}

/** A new slide on a layout, with an empty copy of each of its placeholders. */
export function slideFromLayout(layout: Layout): Slide {
  return {
    id: newId('s'),
    layoutId: layout.id,
    elements: layout.elements
      .filter(
        (element) =>
          element.kind === 'shape' &&
          element.ph &&
          !['dt', 'ftr', 'sldNum'].includes(element.ph.type),
      )
      .map((element) => {
        const { x, y, w, h, name, ph } = element;
        return {
          id: newId(),
          kind: 'shape',
          name,
          x,
          y,
          w,
          h,
          geom: { prst: 'rect' },
          ...(ph ? { ph } : {}),
          text: emptyText(),
        } satisfies ShapeElement;
      }),
  };
}

export function blankDeck(theme: Theme = OFFICE_THEME): Deck {
  const master = defaultMaster(theme);
  const layouts = defaultLayouts(master.id);
  const first = layouts[0];
  if (!first) throw new Error('A master needs a layout.');
  return {
    size: DEFAULT_SIZE,
    masters: [master],
    layouts,
    slides: [slideFromLayout(first)],
    media: {},
    defaultStyle: defaultStyle(),
    props: {},
  };
}
