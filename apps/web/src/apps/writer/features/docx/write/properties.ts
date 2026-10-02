import { HIGHLIGHTS, resolveColor } from '../../../shared/model/color';
import type {
  Border,
  NumRef,
  ParagraphBorders,
  ParaProps,
  RunProps,
  TableBorders,
  Theme,
  UnderlineStyle,
} from '../../../shared/model/types';
import { ptToEmu, ptToTwips } from '../../../shared/model/units';
import { colorAttrs, FILL, LINE_COLOR, wordHex } from '../color';
import { el, join, val, type Markup } from '../xml';

/**
 * Run and paragraph formatting as `w:rPr` and `w:pPr`, their children in
 * the order Word's schema lays down, which Word insists on.
 */

export const twips = ptToTwips;
export const halfPoints = (pt: number): number => Math.round(pt * 2);

/** An on/off property: bare when on, `w:val="0"` when turned off against a style. */
export const onOff = (name: string, value: boolean | undefined): Markup =>
  value === undefined ? null : value ? el(name) : val(name, '0');

/** A font as `w:rFonts`; the theme's fonts by their theme names. */
export function fonts(font: string | undefined): Markup {
  if (!font) return null;
  if (font === '+body' || font === '+heading') {
    const theme = font === '+body' ? 'minor' : 'major';
    return el('w:rFonts', {
      'w:asciiTheme': `${theme}HAnsi`,
      'w:hAnsiTheme': `${theme}HAnsi`,
      'w:eastAsiaTheme': `${theme}EastAsia`,
      'w:cstheme': `${theme}Bidi`,
    });
  }
  return el('w:rFonts', { 'w:ascii': font, 'w:hAnsi': font, 'w:eastAsia': font, 'w:cs': font });
}

export function border(name: string, value: Border | undefined, theme: Theme): Markup {
  if (!value) return null;
  if (value.style === 'none') return val(name, 'nil');
  return el(name, {
    'w:val': value.style,
    'w:sz': Math.round(value.width * 8),
    'w:space': Math.round(value.space),
    ...colorAttrs(value.color, theme, LINE_COLOR),
  });
}

export const shading = (fill: string | undefined, theme: Theme): Markup =>
  fill
    ? el('w:shd', { 'w:val': 'clear', 'w:color': 'auto', ...colorAttrs(fill, theme, FILL) })
    : null;

const highlightName = (hex: string) =>
  Object.entries(HIGHLIGHTS).find(([, value]) => value === hex.toLowerCase())?.[0];

const alpha = (value: number) => el('w14:alpha', { 'w14:val': Math.round((1 - value) * 100000) });

/** A colour for Word 2010's text effects, which take plain RGB. */
const effectColor = (color: string, theme: Theme, see = 1) =>
  el(
    'w14:srgbClr',
    { 'w14:val': wordHex(resolveColor(color, theme) ?? '#000000') },
    see < 1 && alpha(see),
  );

/** Outline, shadow and glow, which Word keeps in its 2010 namespace after the rest. */
function effects(run: RunProps, theme: Theme): Markup[] {
  const { glow, shadow, textOutline } = run;
  return [
    glow &&
      el('w14:glow', { 'w14:rad': ptToEmu(glow.size) }, effectColor(glow.color, theme, glow.alpha)),
    shadow &&
      el(
        'w14:shadow',
        {
          'w14:blurRad': ptToEmu(shadow.blur),
          'w14:dist': ptToEmu(shadow.distance),
          'w14:dir': Math.round(shadow.angle * 60000),
          'w14:sx': 100000,
          'w14:sy': 100000,
          'w14:kx': 0,
          'w14:ky': 0,
          'w14:algn': 'tl',
        },
        effectColor(shadow.color, theme, shadow.alpha),
      ),
    textOutline &&
      el(
        'w14:textOutline',
        {
          'w14:w': ptToEmu(textOutline.width),
          'w14:cap': 'flat',
          'w14:cmpd': 'sng',
          'w14:algn': 'ctr',
        },
        el('w14:solidFill', {}, effectColor(textOutline.color, theme)),
        el('w14:prstDash', { 'w14:val': 'solid' }),
        el('w14:round'),
      ),
  ];
}

/** Underlines Word names differently from Writer. */
export const WORD_UNDERLINES: Partial<Record<UnderlineStyle, string>> = {
  dashHeavy: 'dashedHeavy',
};

/** The children of a `w:rPr`, for runs, styles and list levels alike. */
export function runProperties(
  run: RunProps,
  theme: Theme,
  { style, lang }: { style?: string; lang?: string } = {},
): string {
  const highlight = run.highlight ? highlightName(run.highlight) : undefined;
  // A highlight that isn't one of Word's fifteen can only be kept as shading.
  const shade = run.shading ?? (run.highlight && !highlight ? run.highlight : undefined);
  return join([
    style && val('w:rStyle', style),
    fonts(run.font),
    onOff('w:b', run.bold),
    onOff('w:bCs', run.bold),
    onOff('w:i', run.italic),
    onOff('w:iCs', run.italic),
    onOff('w:caps', run.caps),
    onOff('w:smallCaps', run.smallCaps),
    onOff('w:strike', run.strike),
    onOff('w:dstrike', run.dstrike),
    onOff('w:vanish', run.hidden),
    run.color && el('w:color', colorAttrs(run.color, theme)),
    run.spacing !== undefined && val('w:spacing', twips(run.spacing)),
    run.size !== undefined && val('w:sz', halfPoints(run.size)),
    run.size !== undefined && val('w:szCs', halfPoints(run.size)),
    highlight && val('w:highlight', highlight),
    run.underline &&
      el('w:u', {
        'w:val': WORD_UNDERLINES[run.underline] ?? run.underline,
        ...colorAttrs(run.underlineColor, theme, LINE_COLOR),
      }),
    border('w:bdr', run.border, theme),
    shading(shade, theme),
    run.vertAlign && val('w:vertAlign', run.vertAlign),
    lang && el('w:lang', { 'w:val': lang, 'w:eastAsia': lang, 'w:bidi': 'ar-SA' }),
    effects(run, theme),
  ]);
}

export function rPr(run: RunProps, theme: Theme, style?: string): string {
  const body = runProperties(run, theme, { style });
  return body ? `<w:rPr>${body}</w:rPr>` : '';
}

const JC = { left: 'left', center: 'center', right: 'right', justify: 'both' } as const;

export function spacing(para: ParaProps): Markup {
  const { spaceBefore, spaceAfter, line, lineRule } = para;
  if (spaceBefore === undefined && spaceAfter === undefined && line === undefined) return null;
  const rule = lineRule ?? 'auto';
  return el('w:spacing', {
    'w:before': spaceBefore === undefined ? undefined : twips(spaceBefore),
    'w:after': spaceAfter === undefined ? undefined : twips(spaceAfter),
    'w:line':
      line === undefined ? undefined : rule === 'auto' ? Math.round(line * 240) : twips(line),
    'w:lineRule': line === undefined ? undefined : rule,
  });
}

function indent(para: ParaProps): Markup {
  const { indentLeft, indentRight, indentFirst } = para;
  if (indentLeft === undefined && indentRight === undefined && indentFirst === undefined)
    return null;
  return el('w:ind', {
    'w:left': indentLeft === undefined ? undefined : twips(indentLeft),
    'w:right': indentRight === undefined ? undefined : twips(indentRight),
    'w:firstLine': indentFirst !== undefined && indentFirst >= 0 ? twips(indentFirst) : undefined,
    'w:hanging': indentFirst !== undefined && indentFirst < 0 ? twips(-indentFirst) : undefined,
  });
}

export function paragraphBorders(borders: ParagraphBorders | undefined, theme: Theme): Markup {
  if (!borders) return null;
  const body = join(
    (['top', 'left', 'bottom', 'right', 'between'] as const).map((side) =>
      border(`w:${side}`, borders[side], theme),
    ),
  );
  return body && `<w:pBdr>${body}</w:pBdr>`;
}

/** Table and cell borders, in the order `w:tblBorders` and `w:tcBorders` share. */
export function tableBorders(
  name: string,
  borders: TableBorders | null | undefined,
  theme: Theme,
): Markup {
  if (!borders) return null;
  const body = join(
    (['top', 'left', 'bottom', 'right', 'insideH', 'insideV'] as const).map((side) =>
      border(`w:${side}`, borders[side], theme),
    ),
  );
  return body && el(name, {}, body);
}

function tabs(para: ParaProps): Markup {
  if (!para.tabs?.length) return null;
  return el(
    'w:tabs',
    {},
    para.tabs.map((stop) =>
      el('w:tab', {
        'w:val': stop.clear ? 'clear' : stop.align,
        'w:leader': stop.leader === 'none' ? undefined : stop.leader,
        'w:pos': twips(stop.pos),
      }),
    ),
  );
}

export interface ParagraphExtras {
  style?: string;
  num?: NumRef | null;
  /** Word's id for the paragraph's list. */
  numId?: number;
  /** The paragraph mark's formatting. */
  mark?: RunProps | null;
  /** A frame, as a drop cap's letter stands in. */
  frame?: Markup;
}

/** The children of a `w:pPr`, for paragraphs, styles and list levels alike. */
export function paragraphProperties(
  para: ParaProps,
  theme: Theme,
  extras: ParagraphExtras = {},
): string {
  const { style, num, numId, mark, frame } = extras;
  const markRun = mark ? runProperties(mark, theme) : '';
  return join([
    style && val('w:pStyle', style),
    onOff('w:keepNext', para.keepNext),
    onOff('w:keepLines', para.keepLines),
    onOff('w:pageBreakBefore', para.pageBreakBefore),
    frame,
    onOff('w:widowControl', para.widowControl),
    num &&
      numId !== undefined &&
      el('w:numPr', {}, val('w:ilvl', num.level), val('w:numId', numId)),
    paragraphBorders(para.borders, theme),
    shading(para.shading, theme),
    tabs(para),
    spacing(para),
    indent(para),
    onOff('w:contextualSpacing', para.contextualSpacing),
    para.align && val('w:jc', JC[para.align]),
    para.outlineLevel !== undefined && val('w:outlineLvl', para.outlineLevel),
    markRun && `<w:rPr>${markRun}</w:rPr>`,
  ]);
}

export function pPr(para: ParaProps, theme: Theme, extras?: ParagraphExtras): string {
  const body = paragraphProperties(para, theme, extras);
  return body ? `<w:pPr>${body}</w:pPr>` : '';
}
