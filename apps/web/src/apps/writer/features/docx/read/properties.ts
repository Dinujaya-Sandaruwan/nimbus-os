import { HIGHLIGHTS } from '../../../shared/model/color';
import type {
  Align,
  Border,
  BorderStyle,
  ParagraphBorders,
  ParaProps,
  RunProps,
  TabAlign,
  TabLeader,
  TableBorders,
  TabStop,
  TextGlow,
  TextOutline,
  TextShadow,
  UnderlineStyle,
} from '../../../shared/model/types';
import { emuToPt, roundPt, twipsToPt } from '../../../shared/model/units';
import { FILL, LINE_COLOR, readColor } from '../color';
import { WORD_UNDERLINES } from '../write/properties';
import { attr, childVal, kid, kids, numAttr, onOff } from '../xml';

/**
 * `w:rPr` and `w:pPr` back to run and paragraph formatting: what the
 * element sets, and nothing for what it leaves to the styles.
 */

const pt = (twips: number | undefined) => (twips === undefined ? undefined : twipsToPt(twips));

/** Leaves out what's undefined, so formatting only holds what was set. */
function defined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}

const BORDER_STYLES = new Set<string>([
  'single',
  'thick',
  'double',
  'dotted',
  'dashed',
  'dotDash',
  'triple',
  'wave',
]);

export function readBorder(node: Element | undefined): Border | undefined {
  if (!node) return undefined;
  const style = attr(node, 'w:val') ?? 'single';
  if (style === 'nil' || style === 'none')
    return { style: 'none', width: 0, color: 'auto', space: 0 };
  return {
    // Word's other lines (dash-dot-dot, thin-thick) are drawn as the nearest Writer has.
    style: (BORDER_STYLES.has(style)
      ? style
      : style.includes('ash')
        ? 'dashed'
        : 'single') as BorderStyle,
    width: (numAttr(node, 'w:sz') ?? 4) / 8,
    color: readColor(node, LINE_COLOR) ?? 'auto',
    space: numAttr(node, 'w:space') ?? 0,
  };
}

/** Borders keyed by side, for paragraphs, tables and cells, reading `start` and `end` as left and right. */
function sides<K extends string>(parent: Element | undefined, names: readonly K[]) {
  if (!parent) return undefined;
  const alias: Record<string, string> = { left: 'start', right: 'end' };
  const out: Partial<Record<K, Border>> = {};
  for (const side of names) {
    const border = readBorder(kid(parent, `w:${side}`) ?? kid(parent, `w:${alias[side] ?? side}`));
    if (border) out[side] = border;
  }
  return Object.keys(out).length ? out : undefined;
}

export const readParagraphBorders = (node: Element | undefined): ParagraphBorders | undefined =>
  sides(node, ['top', 'bottom', 'left', 'right', 'between'] as const);

export const readTableBorders = (node: Element | undefined): TableBorders | undefined =>
  sides(node, ['top', 'bottom', 'left', 'right', 'insideH', 'insideV'] as const);

/** A `w:shd`'s fill; a solid pattern shows its pattern colour instead. */
export function readShading(node: Element | undefined): string | undefined {
  if (!node) return undefined;
  if (attr(node, 'w:val') === 'solid') {
    const color = readColor(node, LINE_COLOR);
    if (color && color !== 'auto') return color;
  }
  const fill = readColor(node, FILL);
  return fill === 'auto' ? undefined : fill;
}

/** A theme font by the name the model gives it, else the font Latin text uses. */
function readFont(node: Element | undefined): string | undefined {
  if (!node) return undefined;
  const theme = attr(node, 'w:asciiTheme') ?? attr(node, 'w:hAnsiTheme');
  if (theme) return theme.startsWith('major') ? '+heading' : '+body';
  return (
    attr(node, 'w:ascii') ??
    attr(node, 'w:hAnsi') ??
    attr(node, 'w:cs') ??
    attr(node, 'w:eastAsia') ??
    undefined
  );
}

const UNDERLINES: Record<string, UnderlineStyle> = Object.fromEntries(
  Object.entries(WORD_UNDERLINES).map(([writer, word]) => [word, writer as UnderlineStyle]),
);

/** The underlines Word has that Writer draws as its nearest. */
const NEAREST_UNDERLINE: Record<string, UnderlineStyle> = {
  dashLongHeavy: 'dashHeavy',
  dashDotHeavy: 'dotDash',
  dashDotDotHeavy: 'dotDotDash',
};

function effectColor(parent: Element | undefined) {
  const rgb = parent && kids(parent).find((node) => node.localName === 'srgbClr');
  if (!rgb) return { color: '#000000', alpha: 1 };
  const alpha = kids(rgb).find((node) => node.localName === 'alpha');
  const value = alpha ? numAttr(alpha, 'w14:val') : undefined;
  return {
    color: `#${(attr(rgb, 'w14:val') ?? '000000').toLowerCase()}`,
    alpha: value === undefined ? 1 : roundPt(1 - value / 100000),
  };
}

const emu = (node: Element, name: string) => roundPt(emuToPt(numAttr(node, name) ?? 0));

/** Word 2010's outline, shadow and glow. */
function readEffects(rPr: Element, run: RunProps): void {
  const glow = kid(rPr, 'w14:glow');
  if (glow) {
    const { color, alpha } = effectColor(glow);
    run.glow = { color, alpha, size: emu(glow, 'w14:rad') } satisfies TextGlow;
  }
  const shadow = kid(rPr, 'w14:shadow');
  if (shadow) {
    const { color, alpha } = effectColor(shadow);
    run.shadow = {
      color,
      alpha,
      blur: emu(shadow, 'w14:blurRad'),
      distance: emu(shadow, 'w14:dist'),
      angle: Math.round((numAttr(shadow, 'w14:dir') ?? 0) / 60000),
    } satisfies TextShadow;
  }
  const outline = kid(rPr, 'w14:textOutline');
  const fill = kid(outline, 'w14:solidFill');
  if (outline && fill)
    run.textOutline = {
      width: emu(outline, 'w14:w'),
      color: effectColor(fill).color,
    } satisfies TextOutline;
}

/** A `w:rPr` as run formatting, with the character style it names. */
export function readRun(rPr: Element | undefined): { run: RunProps; style?: string } {
  if (!rPr) return { run: {} };
  const size = numAttr(kid(rPr, 'w:sz'), 'w:val');
  const spacing = numAttr(kid(rPr, 'w:spacing'), 'w:val');
  const highlight = childVal(rPr, 'w:highlight');
  const u = kid(rPr, 'w:u');
  const underline = attr(u, 'w:val');
  const vertAlign = childVal(rPr, 'w:vertAlign');
  const run: RunProps = defined({
    font: readFont(kid(rPr, 'w:rFonts')),
    size: size === undefined ? undefined : size / 2,
    bold: onOff(rPr, 'w:b'),
    italic: onOff(rPr, 'w:i'),
    underline: underline
      ? (UNDERLINES[underline] ?? NEAREST_UNDERLINE[underline] ?? (underline as UnderlineStyle))
      : undefined,
    underlineColor: u ? readColor(u, LINE_COLOR) : undefined,
    strike: onOff(rPr, 'w:strike'),
    dstrike: onOff(rPr, 'w:dstrike'),
    color: readColor(kid(rPr, 'w:color')),
    highlight: highlight ? HIGHLIGHTS[highlight] : undefined,
    shading: readShading(kid(rPr, 'w:shd')),
    border: readBorder(kid(rPr, 'w:bdr')),
    vertAlign: vertAlign === 'superscript' || vertAlign === 'subscript' ? vertAlign : undefined,
    caps: onOff(rPr, 'w:caps'),
    smallCaps: onOff(rPr, 'w:smallCaps'),
    hidden: onOff(rPr, 'w:vanish'),
    spacing: pt(spacing),
  });
  if (run.underlineColor === 'auto') delete run.underlineColor;
  readEffects(rPr, run);
  const style = childVal(rPr, 'w:rStyle');
  return style ? { run, style } : { run };
}

const JC: Record<string, Align> = {
  left: 'left',
  start: 'left',
  center: 'center',
  right: 'right',
  end: 'right',
  both: 'justify',
  distribute: 'justify',
};

const TAB_ALIGNS = new Set<string>(['left', 'center', 'right', 'decimal', 'bar']);
const LEADERS: Record<string, TabLeader> = {
  dot: 'dot',
  hyphen: 'hyphen',
  underscore: 'underscore',
  heavy: 'underscore',
  middleDot: 'middleDot',
};

function readTabs(node: Element | undefined): TabStop[] | undefined {
  const stops = kids(node, 'w:tab').map((tab): TabStop => {
    const value = attr(tab, 'w:val') ?? 'left';
    const align = value === 'start' ? 'left' : value === 'end' ? 'right' : value;
    const stop: TabStop = {
      pos: pt(numAttr(tab, 'w:pos')) ?? 0,
      align: (TAB_ALIGNS.has(align) ? align : 'left') as TabAlign,
      leader: LEADERS[attr(tab, 'w:leader') ?? ''] ?? 'none',
    };
    if (value === 'clear') stop.clear = true;
    return stop;
  });
  return stops.length ? stops : undefined;
}

function readSpacing(node: Element | undefined): ParaProps {
  if (!node) return {};
  const line = numAttr(node, 'w:line');
  const rule = attr(node, 'w:lineRule') ?? 'auto';
  const lineRule = rule === 'exact' || rule === 'atLeast' ? rule : 'auto';
  return defined({
    spaceBefore: pt(numAttr(node, 'w:before')),
    spaceAfter: pt(numAttr(node, 'w:after')),
    line:
      line === undefined ? undefined : lineRule === 'auto' ? roundPt(line / 240) : twipsToPt(line),
    lineRule: line === undefined ? undefined : lineRule,
  });
}

function readIndent(node: Element | undefined): ParaProps {
  if (!node) return {};
  const hanging = numAttr(node, 'w:hanging');
  const first = numAttr(node, 'w:firstLine');
  return defined({
    indentLeft: pt(numAttr(node, 'w:left') ?? numAttr(node, 'w:start')),
    indentRight: pt(numAttr(node, 'w:right') ?? numAttr(node, 'w:end')),
    indentFirst: hanging !== undefined ? -twipsToPt(hanging) : pt(first),
  });
}

export interface ReadParagraph {
  props: ParaProps;
  style?: string;
  /** Word's list id and level; list id 0 takes a list away. */
  num?: { numId: string; level: number };
  /** The paragraph mark's formatting. */
  mark?: RunProps;
}

/** A `w:pPr` as paragraph formatting, with its style, list and mark. */
export function readParagraph(pPr: Element | undefined): ReadParagraph {
  if (!pPr) return { props: {} };
  const jc = childVal(pPr, 'w:jc');
  const outline = numAttr(kid(pPr, 'w:outlineLvl'), 'w:val');
  const props: ParaProps = defined({
    align: jc ? JC[jc] : undefined,
    ...readIndent(kid(pPr, 'w:ind')),
    ...readSpacing(kid(pPr, 'w:spacing')),
    contextualSpacing: onOff(pPr, 'w:contextualSpacing'),
    keepNext: onOff(pPr, 'w:keepNext'),
    keepLines: onOff(pPr, 'w:keepLines'),
    pageBreakBefore: onOff(pPr, 'w:pageBreakBefore'),
    widowControl: onOff(pPr, 'w:widowControl'),
    // Level 9 is body text, which is no outline level at all.
    outlineLevel: outline !== undefined && outline < 9 ? outline : undefined,
    shading: readShading(kid(pPr, 'w:shd')),
    borders: readParagraphBorders(kid(pPr, 'w:pBdr')),
    tabs: readTabs(kid(pPr, 'w:tabs')),
  });
  const out: ReadParagraph = { props };
  const style = childVal(pPr, 'w:pStyle');
  if (style) out.style = style;
  const numPr = kid(pPr, 'w:numPr');
  const numId = childVal(numPr, 'w:numId');
  if (numId !== null) out.num = { numId, level: numAttr(kid(numPr, 'w:ilvl'), 'w:val') ?? 0 };
  const mark = readRun(kid(pPr, 'w:rPr')).run;
  if (Object.keys(mark).length) out.mark = mark;
  return out;
}
