import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { blankDeck, slideFromLayout, textOf } from '../../shared/model/defaults';
import { OFFICE_THEME } from '@/components/office/theme';
import type {
  ChartElement,
  Deck,
  GroupElement,
  PictureElement,
  ShapeElement,
  TableElement,
} from '../../shared/model/types';

import { readPptx } from './read';
import { writePptx } from './write';
import { angleXml } from './writeDrawing';
import { attr, deep, kid, kids, parseXml, relAttr } from './xml';

const PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
);

function sample(): Deck {
  const deck = blankDeck({ ...OFFICE_THEME });
  deck.props = { title: 'Quarterly <review>', creator: 'Ada' };
  const titleSlide = deck.slides[0];
  if (!titleSlide) throw new Error('no slide');
  const title = titleSlide.elements[0] as ShapeElement;
  title.text = textOf('Hello & welcome');
  titleSlide.notes = 'First line\nSecond line';
  titleSlide.transition = { type: 'push', dir: 'l', duration: 1.2 };

  const layout = deck.layouts[1] ?? deck.layouts[0];
  if (!layout) throw new Error('no layout');
  const second = slideFromLayout(layout);
  second.hidden = true;
  second.bg = { type: 'solid', color: 'accent1-25' };
  const box: ShapeElement = {
    id: 'box',
    kind: 'shape',
    name: 'Box 1',
    x: 10,
    y: 20,
    w: 300,
    h: 100,
    rot: 45,
    flipH: true,
    geom: { prst: 'roundRect', adj: { adj: 20000 } },
    fill: {
      type: 'gradient',
      angle: 90,
      stops: [
        { pos: 0, color: 'accent1+40' },
        { pos: 1, color: '#ff0000', alpha: 0.5 },
      ],
    },
    line: { fill: { type: 'solid', color: 'text1' }, width: 2, dash: 'dash', tail: 'triangle' },
    shadow: { blur: 8, dist: 4, dir: 90, color: '#000000', alpha: 0.4 },
    text: {
      body: {
        anchor: 'ctr',
        insets: { l: 1, t: 2, r: 3, b: 4 },
        autofit: 'shrink',
        fontScale: 0.9,
      },
      paras: [
        {
          align: 'ctr',
          level: 1,
          lineSpacing: { pct: 120 },
          spaceBefore: { pts: 6 },
          bullet: { type: 'num', scheme: 'arabicPeriod', start: 3 },
          runs: [
            { text: 'Bold ', bold: true, size: 20, color: 'accent2', font: 'Arial' },
            { text: 'a\nb', italic: true, underline: true, link: 'https://example.com/?a=1&b=2' },
          ],
        },
      ],
    },
  };
  const line: ShapeElement = {
    id: 'line',
    kind: 'shape',
    name: 'Arrow',
    connector: true,
    x: 0,
    y: 0,
    w: 50,
    h: 0,
    geom: { prst: 'straightConnector1' },
    line: { fill: { type: 'solid', color: 'accent1' }, width: 1.5, tail: 'stealth' },
  };
  const picture: PictureElement = {
    id: 'pic',
    kind: 'picture',
    name: 'Picture',
    descr: 'A dot',
    x: 5,
    y: 5,
    w: 40,
    h: 40,
    media: 'm1',
    crop: { l: 0.1, t: 0, r: 0.2, b: 0 },
  };
  const table: TableElement = {
    id: 'table',
    kind: 'table',
    name: 'Table',
    x: 0,
    y: 200,
    w: 200,
    h: 60,
    cols: [100, 100],
    firstRow: true,
    bandRow: true,
    styleId: '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}',
    rows: [
      {
        h: 30,
        cells: [
          { text: textOf('A'), gridSpan: 2, fill: { type: 'solid', color: 'accent3' } },
          { text: textOf(''), hMerge: true },
        ],
      },
      { h: 30, cells: [{ text: textOf('1') }, { text: textOf('2'), anchor: 'ctr' }] },
    ],
  };
  const chart: ChartElement = {
    id: 'chart',
    kind: 'chart',
    name: 'Chart',
    x: 300,
    y: 200,
    w: 300,
    h: 200,
    chartType: 'column',
    grouping: 'stacked',
    title: 'Sales',
    legend: 'b',
    labels: true,
    categories: ['Q1', 'Q2'],
    series: [
      { name: 'North', values: [1, 2.5] },
      { name: 'South', values: [3, 4], color: '#00ff00' },
    ],
  };
  const group: GroupElement = {
    id: 'group',
    kind: 'group',
    name: 'Group',
    x: 400,
    y: 10,
    w: 100,
    h: 100,
    children: [{ ...line, id: 'child', x: 400, y: 10, w: 100, h: 100 }],
  };
  second.elements.push(box, line, picture, table, chart, group);
  second.animations = [
    { id: 'a1', target: 'box', effect: 'fade', trigger: 'click', duration: 0.5, delay: 0 },
    {
      id: 'a2',
      target: 'pic',
      effect: 'flyIn',
      dir: 'l',
      trigger: 'with',
      duration: 1,
      delay: 0.25,
    },
    {
      id: 'a3',
      target: 'line',
      effect: 'wipe',
      dir: 'r',
      trigger: 'after',
      duration: 0.75,
      delay: 0,
    },
    { id: 'a4', target: 'chart', effect: 'zoom', trigger: 'click', duration: 0.5, delay: 0 },
    { id: 'a5', target: 'table', effect: 'appear', trigger: 'click', duration: 0.5, delay: 0 },
  ];
  second.transition = {
    type: 'wipe',
    dir: 'u',
    duration: 0.5,
    advanceClick: false,
    advanceAfter: 5,
  };
  deck.slides.push(second);
  deck.media.m1 = { id: 'm1', mime: 'image/png', ext: 'png', bytes: PNG };
  return deck;
}

function partsOf(bytes: Uint8Array): Record<string, string> {
  const files = unzipSync(bytes);
  const out: Record<string, string> = {};
  for (const [path, data] of Object.entries(files))
    if (path.endsWith('.xml') || path.endsWith('.rels')) out[path] = strFromU8(data);
  return out;
}

const folder = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);

function resolve(from: string, target: string): string {
  const out: string[] = [];
  for (const piece of (folder(from) + target).split('/')) {
    if (piece === '..') out.pop();
    else if (piece && piece !== '.') out.push(piece);
  }
  return out.join('/');
}

describe('writePptx', () => {
  const bytes = writePptx(sample(), 'pptx');
  const files = unzipSync(bytes);
  const parts = partsOf(bytes);

  it('writes every XML part as well-formed XML', () => {
    for (const text of Object.values(parts)) expect(() => parseXml(text)).not.toThrow();
  });

  it('declares a content type for every part in the zip', () => {
    const types = parseXml(parts['[Content_Types].xml'] ?? '');
    const overrides = new Set(kids(types, 'Override').map((each) => attr(each, 'PartName')));
    const defaults = new Set(kids(types, 'Default').map((each) => attr(each, 'Extension')));
    for (const path of Object.keys(files)) {
      if (path === '[Content_Types].xml') continue;
      const ext = path.slice(path.lastIndexOf('.') + 1);
      expect(overrides.has(`/${path}`) || defaults.has(ext), path).toBe(true);
    }
    for (const name of overrides) expect(files[(name ?? '').slice(1)], name).toBeDefined();
    expect(defaults.has('png')).toBe(true);
    expect(defaults.has('xlsx')).toBe(true);
  });

  it('gives each relationship a target in the package', () => {
    for (const [path, text] of Object.entries(parts)) {
      if (!path.endsWith('.rels')) continue;
      const source = path.replace('_rels/', '').replace(/\.rels$/, '');
      for (const rel of kids(parseXml(text), 'Relationship')) {
        if (attr(rel, 'TargetMode') === 'External') continue;
        const target = resolve(source, attr(rel, 'Target') ?? '');
        expect(files[target], `${path} -> ${target}`).toBeDefined();
      }
    }
  });

  it('points r:ids in slides at relationships that exist', () => {
    for (const [path, text] of Object.entries(parts)) {
      if (!/^ppt\/(slides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(path)) continue;
      const rels = parts[`${folder(path)}_rels/${path.slice(folder(path).length)}.rels`] ?? '';
      const ids = new Set(kids(parseXml(rels), 'Relationship').map((rel) => attr(rel, 'Id')));
      for (const match of text.matchAll(/r:(?:id|embed)="([^"]+)"/g))
        expect(ids.has(match[1]), `${path} ${match[1]}`).toBe(true);
    }
  });

  it('wires the presentation to masters, slides and notes in schema order', () => {
    const main = parseXml(parts['ppt/presentation.xml'] ?? '');
    expect(kids(main).map((each) => each.localName)).toEqual([
      'sldMasterIdLst',
      'notesMasterIdLst',
      'sldIdLst',
      'sldSz',
      'notesSz',
      'defaultTextStyle',
    ]);
    const ids = kids(kid(main, 'sldIdLst'), 'sldId').map((each) => Number(attr(each, 'id')));
    expect(ids).toEqual([256, 257]);
    const master = kids(kid(main, 'sldMasterIdLst'), 'sldMasterId')[0];
    expect(Number(attr(master, 'id'))).toBeGreaterThanOrEqual(2147483648);
    expect(relAttr(master, 'id')).toBeTruthy();
  });

  it('keeps master and layout ids unique and at or above the reserved range', () => {
    const master = parseXml(parts['ppt/slideMasters/slideMaster1.xml'] ?? '');
    const ids = kids(kid(master, 'sldLayoutIdLst'), 'sldLayoutId').map((each) =>
      Number(attr(each, 'id')),
    );
    expect(ids.length).toBeGreaterThan(3);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toBeGreaterThan(2147483648);
    expect(kids(master).map((each) => each.localName)).toEqual([
      'cSld',
      'clrMap',
      'sldLayoutIdLst',
      'txStyles',
    ]);
  });

  it('orders a slide’s children as the schema asks', () => {
    const slide = parseXml(parts['ppt/slides/slide2.xml'] ?? '');
    expect(kids(slide).map((each) => each.localName)).toEqual([
      'cSld',
      'clrMapOvr',
      'AlternateContent',
      'timing',
    ]);
    expect(attr(slide, 'show')).toBe('0');
  });

  it('numbers shapes uniquely within a slide', () => {
    const slide = parseXml(parts['ppt/slides/slide2.xml'] ?? '');
    const ids = deep(slide, 'cNvPr').map((each) => attr(each, 'id'));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('writes a theme with three of each format', () => {
    const theme = parseXml(parts['ppt/theme/theme1.xml'] ?? '');
    for (const list of ['fillStyleLst', 'lnStyleLst', 'effectStyleLst', 'bgFillStyleLst'])
      expect(kids(deep(theme, list)[0]).length, list).toBeGreaterThanOrEqual(3);
    expect(attr(kids(kid(deep(theme, 'clrScheme')[0], 'accent1'))[0], 'val')).toBe('4472C4');
  });

  it('sets the main part’s type by the kind of file', () => {
    for (const [kind, needle] of [
      ['pptx', 'presentation.main+xml'],
      ['potx', 'template.main+xml'],
      ['ppsx', 'slideshow.main+xml'],
    ] as const) {
      const types = strFromU8(
        unzipSync(writePptx(sample(), kind))['[Content_Types].xml'] ?? new Uint8Array(),
      );
      expect(types).toContain(needle);
    }
  });
});

describe('readPptx', () => {
  const original = sample();
  const { deck, warnings } = readPptx(writePptx(original, 'pptx'));

  it('reads back without warnings', () => {
    expect(warnings).toEqual([]);
  });

  it('keeps the deck’s structure', () => {
    expect(deck.size).toEqual(original.size);
    expect(deck.masters).toHaveLength(1);
    expect(deck.layouts.map((each) => each.name)).toEqual(
      original.layouts.map((each) => each.name),
    );
    expect(deck.layouts.map((each) => each.type)).toEqual(
      original.layouts.map((each) => each.type),
    );
    expect(deck.slides).toHaveLength(2);
    expect(deck.props.title).toBe('Quarterly <review>');
    expect(deck.props.creator).toBe('Ada');
    expect(deck.masters[0]?.theme.colors.accent1).toBe('#4472c4');
    expect(deck.masters[0]?.theme.fonts).toEqual(OFFICE_THEME.fonts);
  });

  it('puts following placeholders where their layout does', () => {
    const slide = deck.slides[0];
    const title = slide?.elements[0] as ShapeElement;
    const originalTitle = original.slides[0]?.elements[0] as ShapeElement;
    expect(title.ownBox).toBeUndefined();
    expect(title.x).toBeCloseTo(originalTitle.x);
    expect(title.w).toBeCloseTo(originalTitle.w);
    expect(title.text?.paras[0]?.runs[0]?.text).toBe('Hello & welcome');
  });

  it('keeps notes, hidden slides, transitions and backgrounds', () => {
    expect(deck.slides[0]?.notes).toBe('First line\nSecond line');
    expect(deck.slides[0]?.transition).toEqual({ type: 'push', dir: 'l', duration: 1.2 });
    expect(deck.slides[1]?.hidden).toBe(true);
    expect(deck.slides[1]?.bg).toEqual({ type: 'solid', color: 'accent1-25' });
    expect(deck.slides[1]?.transition).toEqual({
      type: 'wipe',
      dir: 'u',
      duration: 0.5,
      advanceClick: false,
      advanceAfter: 5,
    });
  });

  const find = (name: string) => deck.slides[1]?.elements.find((each) => each.name === name);

  it('keeps a shape’s geometry, fill, line, shadow and text', () => {
    const box = find('Box 1') as ShapeElement;
    expect(box).toMatchObject({ x: 10, y: 20, w: 300, h: 100, rot: 45, flipH: true });
    expect(box.geom).toEqual({ prst: 'roundRect', adj: { adj: 20000 } });
    expect(box.fill).toEqual({
      type: 'gradient',
      angle: 90,
      stops: [
        { pos: 0, color: 'accent1+40' },
        { pos: 1, color: '#ff0000', alpha: 0.5 },
      ],
    });
    expect(box.line).toEqual({
      fill: { type: 'solid', color: 'text1' },
      width: 2,
      dash: 'dash',
      tail: 'triangle',
    });
    expect(box.shadow).toEqual({ blur: 8, dist: 4, dir: 90, color: '#000000', alpha: 0.4 });
    expect(box.text?.body).toEqual({
      anchor: 'ctr',
      insets: { l: 1, t: 2, r: 3, b: 4 },
      autofit: 'shrink',
      fontScale: 0.9,
    });
    const para = box.text?.paras[0];
    expect(para).toMatchObject({
      align: 'ctr',
      level: 1,
      lineSpacing: { pct: 120 },
      spaceBefore: { pts: 6 },
      bullet: { type: 'num', scheme: 'arabicPeriod', start: 3 },
    });
    expect(para?.runs.map((run) => run.text)).toEqual(['Bold ', 'a', '\n', 'b']);
    expect(para?.runs[0]).toMatchObject({ bold: true, size: 20, color: 'accent2', font: 'Arial' });
    expect(para?.runs[1]).toMatchObject({
      italic: true,
      underline: true,
      link: 'https://example.com/?a=1&b=2',
    });
  });

  it('keeps pictures and their crops and bytes', () => {
    const picture = find('Picture') as PictureElement;
    expect(picture.kind).toBe('picture');
    expect(picture.descr).toBe('A dot');
    expect(picture.crop).toEqual({ l: 0.1, t: 0, r: 0.2, b: 0 });
    expect(deck.media[picture.media]?.bytes).toEqual(PNG);
    expect(deck.media[picture.media]?.mime).toBe('image/png');
  });

  it('keeps lines as connectors', () => {
    const line = find('Arrow') as ShapeElement;
    expect(line.connector).toBe(true);
    expect(line.line?.tail).toBe('stealth');
  });

  it('keeps tables with merges and fills', () => {
    const table = find('Table') as TableElement;
    expect(table.kind).toBe('table');
    expect(table.cols).toEqual([100, 100]);
    expect(table.firstRow).toBe(true);
    expect(table.styleId).toBe('{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}');
    expect(table.rows[0]?.cells[0]?.gridSpan).toBe(2);
    expect(table.rows[0]?.cells[0]?.fill).toEqual({ type: 'solid', color: 'accent3' });
    expect(table.rows[0]?.cells[1]?.hMerge).toBe(true);
    expect(table.rows[1]?.cells[1]?.anchor).toBe('ctr');
    expect(table.rows[1]?.cells[0]?.text.paras[0]?.runs[0]?.text).toBe('1');
  });

  it('keeps charts with their data', () => {
    const chart = find('Chart') as ChartElement;
    expect(chart).toMatchObject({
      kind: 'chart',
      chartType: 'column',
      grouping: 'stacked',
      title: 'Sales',
      legend: 'b',
      labels: true,
      categories: ['Q1', 'Q2'],
    });
    expect(chart.series[0]).toMatchObject({ name: 'North', values: [1, 2.5] });
    expect(chart.series[1]).toMatchObject({ name: 'South', values: [3, 4], color: '#00ff00' });
  });

  it('keeps groups in slide coordinates', () => {
    const group = find('Group') as GroupElement;
    expect(group.children[0]).toMatchObject({ x: 400, y: 10, w: 100, h: 100 });
  });

  it('keeps entrance animations in click order', () => {
    const animations = deck.slides[1]?.animations ?? [];
    const target = (name: string) => find(name)?.id;
    expect(animations.map((each) => [each.target, each.effect, each.trigger, each.dir])).toEqual([
      [target('Box 1'), 'fade', 'click', undefined],
      [target('Picture'), 'flyIn', 'with', 'l'],
      [target('Arrow'), 'wipe', 'after', 'r'],
      [target('Chart'), 'zoom', 'click', undefined],
      [target('Table'), 'appear', 'click', undefined],
    ]);
    expect(animations[1]?.duration).toBe(1);
    expect(animations[1]?.delay).toBe(0.25);
  });

  it('survives a second trip unchanged', () => {
    const once = readPptx(writePptx(deck, 'pptx')).deck;
    expect(once.slides[1]?.elements.length).toBe(deck.slides[1]?.elements.length);
    expect(once.slides[1]?.animations?.length).toBe(5);
    expect(once.slides[0]?.notes).toBe(deck.slides[0]?.notes);
  });

  it('refuses what isn’t a presentation', () => {
    expect(() => readPptx(new Uint8Array([1, 2, 3]))).toThrow(/PowerPoint/);
  });
});

describe('details on a second reading', () => {
  const deck = blankDeck(OFFICE_THEME);
  const [slide] = deck.slides;
  if (!slide) throw new Error('Expected a slide.');
  const layout = deck.layouts.find((each) => each.id === slide.layoutId);
  const numberBox = layout?.elements.find((each) => each.ph?.type === 'sldNum');
  if (!numberBox?.ph) throw new Error('Expected a slide number placeholder.');
  const box: ShapeElement = {
    id: 'linked',
    name: 'Linked',
    kind: 'shape',
    x: 10,
    y: 10,
    w: 200,
    h: 50,
    geom: { prst: 'rect' },
    txBox: true,
    text: {
      body: {},
      paras: [{ runs: [{ text: 'Go here', link: 'https://example.com/a?b=1&c=2' }] }],
    },
  };
  const number: ShapeElement = {
    id: 'number',
    name: numberBox.name,
    kind: 'shape',
    x: numberBox.x,
    y: numberBox.y,
    w: numberBox.w,
    h: numberBox.h,
    geom: { prst: 'rect' },
    ph: numberBox.ph,
    text: { body: {}, paras: [{ runs: [{ text: '‹#›', field: 'slidenum' }] }] },
  };
  const wide: Deck = {
    ...deck,
    size: { w: 720, h: 540 },
    slides: [{ ...slide, elements: [box, number] }],
  };
  const { deck: back } = readPptx(writePptx(wide, 'pptx'));

  it('keeps links and their addresses', () => {
    const element = back.slides[0]?.elements.find((each) => each.name === 'Linked');
    expect(element?.kind === 'shape' && element.text?.paras[0]?.runs[0]?.link).toBe(
      'https://example.com/a?b=1&c=2',
    );
  });

  it('keeps slide numbers as fields', () => {
    const element = back.slides[0]?.elements.find((each) => each.ph?.type === 'sldNum');
    expect(element?.kind === 'shape' && element.text?.paras[0]?.runs[0]?.field).toBe('slidenum');
  });

  it('keeps the slide size', () => {
    expect(back.size).toEqual({ w: 720, h: 540 });
  });
});

describe('angles in the file', () => {
  it('stay at or above nothing and short of a full turn, as the schema asks', () => {
    expect(angleXml(90)).toBe(5400000);
    expect(angleXml(360)).toBe(0);
    expect(angleXml(-90)).toBe(16200000);
    expect(angleXml(359.9999999)).toBe(0);
  });
});
