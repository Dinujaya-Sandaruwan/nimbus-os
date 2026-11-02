/**
 * Inheritance. A placeholder takes what it doesn't say from its layout's
 * placeholder, then the master's, then the master's text styles; a colour
 * in a theme slot goes through the master's colour map to the theme.
 */
import { resolveColor, type ColorTheme } from '@/components/office/color';

import type {
  BodyProps,
  Color,
  Deck,
  Layout,
  LevelStyle,
  Master,
  Placeholder,
  ShapeElement,
  Slide,
  SlideElement,
  Surface,
  TextBody,
} from './types';

export const isSlide = (surface: Surface): surface is Slide => 'layoutId' in surface;
export const isLayout = (surface: Surface): surface is Layout => 'masterId' in surface;
export const isMaster = (surface: Surface): surface is Master => 'txStyles' in surface;

export function layoutOf(deck: Deck, surface: Surface): Layout | undefined {
  if (isLayout(surface)) return surface;
  if (isSlide(surface))
    return deck.layouts.find((layout) => layout.id === surface.layoutId) ?? deck.layouts[0];
  return undefined;
}

export function masterOf(deck: Deck, surface: Surface): Master {
  if (isMaster(surface)) return surface;
  const layout = layoutOf(deck, surface);
  const master = deck.masters.find((each) => each.id === layout?.masterId) ?? deck.masters[0];
  if (!master) throw new Error('A presentation needs a slide master.');
  return master;
}

const paletteCache = new WeakMap<Master, ColorTheme>();

/** The master's theme colours as text and background mean them, for the colour palette too. */
export function paletteOf(master: Master): ColorTheme {
  const cached = paletteCache.get(master);
  if (cached) return cached;
  const { colors } = master.theme;
  const { clrMap } = master;
  const palette: ColorTheme = {
    colors: {
      ...colors,
      lt1: colors[clrMap.bg1],
      dk1: colors[clrMap.tx1],
      lt2: colors[clrMap.bg2],
      dk2: colors[clrMap.tx2],
    },
  };
  paletteCache.set(master, palette);
  return palette;
}

export function colorHex(color: Color | undefined, master: Master, fallback = '#000000'): string {
  return resolveColor(color, paletteOf(master)) ?? fallback;
}

/** A font's real name: theme fonts are looked up, others are as they are. */
export function fontName(font: string | undefined, master: Master): string {
  const { major, minor } = master.theme.fonts;
  if (!font) return minor;
  if (font.startsWith('+mj')) return major;
  if (font.startsWith('+mn')) return minor;
  return font;
}

const TITLE_TYPES = new Set(['title', 'ctrTitle']);

/** The family a placeholder type falls in, so a layout's and master's can be matched. */
function family(type: string): string {
  if (TITLE_TYPES.has(type)) return 'title';
  if (type === 'dt' || type === 'ftr' || type === 'sldNum') return type;
  return 'body';
}

/** The placeholder `ph` takes after among `elements`: by index, then by type. */
export function findPlaceholder(
  elements: readonly SlideElement[],
  ph: Placeholder,
): SlideElement | undefined {
  const placed = elements.filter((element) => element.ph);
  if (ph.idx !== undefined) {
    const byIndex = placed.find((element) => element.ph?.idx === ph.idx);
    if (byIndex) return byIndex;
  }
  return (
    placed.find((element) => element.ph?.type === ph.type && ph.idx === undefined) ??
    placed.find((element) => element.ph?.type === ph.type) ??
    placed.find((element) => family(element.ph?.type ?? '') === family(ph.type))
  );
}

/** The shape's ancestors, nearest first: its layout's placeholder, then its master's. */
export function placeholderChain(
  deck: Deck,
  surface: Surface,
  ph: Placeholder | undefined,
): SlideElement[] {
  if (!ph) return [];
  const chain: SlideElement[] = [];
  if (isSlide(surface)) {
    const inLayout = findPlaceholder(layoutOf(deck, surface)?.elements ?? [], ph);
    if (inLayout) chain.push(inLayout);
  }
  if (!isMaster(surface)) {
    const inMaster = findPlaceholder(masterOf(deck, surface).elements, {
      type: family(ph.type),
    });
    if (inMaster) chain.push(inMaster);
  }
  return chain;
}

export interface TextContext {
  styles: (readonly LevelStyle[])[];
  body: BodyProps;
  /** The colour text in this shape falls back on from its `<a:fontRef>`. */
  defaultColor?: Color;
}

/** Everything a shape's text inherits, nearest first. */
export function textContext(
  deck: Deck,
  surface: Surface,
  element: Pick<ShapeElement, 'ph'>,
  text: TextBody | undefined,
): TextContext {
  const master = masterOf(deck, surface);
  const chain = placeholderChain(deck, surface, element.ph);
  const styles: (readonly LevelStyle[])[] = [];
  if (text?.list) styles.push(text.list);
  for (const ancestor of chain)
    if (ancestor.kind === 'shape' && ancestor.text?.list) styles.push(ancestor.text.list);
  if (element.ph) {
    const type = family(element.ph.type);
    styles.push(
      type === 'title'
        ? master.txStyles.title
        : type === 'body'
          ? master.txStyles.body
          : master.txStyles.other,
    );
  } else {
    styles.push(master.txStyles.other);
  }
  styles.push(deck.defaultStyle);
  // A chain's values give way to the shape's own, which come last.
  const merged = [...chain]
    .reverse()
    .reduce<BodyProps>(
      (sum, each) => (each.kind === 'shape' && each.text ? { ...sum, ...each.text.body } : sum),
      {},
    );
  return {
    styles,
    body: { ...merged, ...text?.body },
    ...(text?.defaultColor ? { defaultColor: text.defaultColor } : {}),
  };
}

/** The style at a level, each property from the nearest place that sets it. */
export function levelStyle(context: TextContext, level: number): LevelStyle {
  const merged: LevelStyle = {};
  for (let i = context.styles.length - 1; i >= 0; i--) {
    const style = context.styles[i]?.[level];
    if (style) Object.assign(merged, style);
  }
  if (context.defaultColor && !context.styles[0]?.[level]?.color) {
    // The shape's style beats inherited text styles but not its own list.
    merged.color = context.defaultColor;
  }
  return merged;
}

/** Whether a shape on a slide has nothing typed in it. */
export function isEmptyText(text: TextBody | undefined): boolean {
  return !text || text.paras.every((para) => para.runs.every((run) => run.text === ''));
}

/** What every layout says in its own placeholders: instructions for editing the layout. */
const STOCK_LAYOUT_TEXT = /^click to edit master\b/i;

/** The text a placeholder shows until typed in: its layout's own prompt, if it wrote one. */
export function promptOf(deck: Deck, surface: Surface, ph: Placeholder): string {
  const [ancestor] = placeholderChain(deck, surface, ph);
  if (ancestor?.kind === 'shape' && !isEmptyText(ancestor.text)) {
    const own = ancestor.text?.paras[0]?.runs.map((run) => run.text).join('') ?? '';
    if (!STOCK_LAYOUT_TEXT.test(own)) return own;
  }
  if (ph.type === 'title' || ph.type === 'ctrTitle') return 'Click to add title';
  if (ph.type === 'subTitle') return 'Click to add subtitle';
  return 'Click to add text';
}

const PLACED_ONLY_BY_LAYOUT = new Set(['dt', 'ftr', 'sldNum']);

/**
 * Puts the placeholders that haven't been moved back where their layout
 * says, after the layout or master changed or a slide changed layout.
 */
export function reflowSlide(deck: Deck, slide: Slide): Slide {
  let changed = false as boolean;
  const elements = slide.elements.map((element) => {
    if (!element.ph || element.ownBox) return element;
    const [ancestor] = placeholderChain(deck, slide, element.ph);
    if (!ancestor) return element;
    const { x, y, w, h } = ancestor;
    if (element.x === x && element.y === y && element.w === w && element.h === h) return element;
    changed = true;
    return { ...element, x, y, w, h };
  });
  return changed ? { ...slide, elements } : slide;
}

/** Layouts' placeholders take their master's box the same way. */
export function reflowLayout(deck: Deck, layout: Layout): Layout {
  let changed = false as boolean;
  const elements = layout.elements.map((element) => {
    if (!element.ph || element.ownBox) return element;
    const [ancestor] = placeholderChain(deck, layout, element.ph);
    if (!ancestor) return element;
    const { x, y, w, h } = ancestor;
    if (element.x === x && element.y === y && element.w === w && element.h === h) return element;
    changed = true;
    return { ...element, x, y, w, h };
  });
  return changed ? { ...layout, elements } : layout;
}

export function reflowDeck(deck: Deck): Deck {
  const layouts = deck.layouts.map((layout) => reflowLayout(deck, layout));
  const next = { ...deck, layouts };
  return { ...next, slides: next.slides.map((slide) => reflowSlide(next, slide)) };
}

export const isFooterPlaceholder = (ph: Placeholder | undefined): boolean =>
  !!ph && PLACED_ONLY_BY_LAYOUT.has(ph.type);
