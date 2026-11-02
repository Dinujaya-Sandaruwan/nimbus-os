import {
  paletteShades,
  parseThemeColor,
  resolveColor,
  THEME_SLOTS,
  type ThemeSlot,
} from '@/components/office/color';
import { OFFICE_THEME } from '@/components/office/theme';

import { fontStack, singleLine } from './fonts';
import {
  resolveCharacterStyle,
  resolveParagraphStyle,
  resolveTableRegion,
  resolveTableStyle,
} from './resolve';
import type {
  Border,
  ParaProps,
  RunProps,
  Styles,
  TableBorders,
  TableRegion,
  TextGlow,
  TextOutline,
  TextShadow,
  Theme,
  UnderlineStyle,
} from './types';

/**
 * Formatting to CSS. Theme colours and fonts become CSS variables, so the
 * schema can render a document without knowing its theme and a theme
 * change repaints without re-rendering. Lengths stay in points.
 */

const ALL_SLOTS: ThemeSlot[] = [...THEME_SLOTS, 'hyperlink', 'followedHyperlink'];
const EXTRA_SHADES = [5, 10, 15, 25, 35, 50, -5, -10, -15, -25, -35, -50];

function colorVar(slot: string, shade: number): string {
  if (shade === 0) return `--wc-${slot}`;
  return `--wc-${slot}-${shade > 0 ? 'l' : 'd'}${Math.abs(shade)}`;
}

/** A colour as CSS, or null for `auto`. */
export function colorCss(color: string | undefined): string | null {
  if (!color || color === 'auto') return null;
  const ref = parseThemeColor(color);
  if (!ref) return resolveColor(color, OFFICE_THEME);
  const fallback = resolveColor(color, OFFICE_THEME) ?? '#000000';
  return `var(${colorVar(ref.slot, ref.shade)}, ${fallback})`;
}

export function fontCss(name: string): string {
  if (name === '+body') return 'var(--wf-minor)';
  if (name === '+heading') return 'var(--wf-major)';
  return fontStack(name);
}

/** The CSS variables a theme defines, set on the document's root. */
export function themeVars(theme: Theme): Record<string, string> {
  const vars: Record<string, string> = {
    '--wf-minor': fontStack(theme.fonts.minor),
    '--wf-major': fontStack(theme.fonts.major),
    '--w-single-minor': String(singleLine(theme.fonts.minor)),
    '--w-single-major': String(singleLine(theme.fonts.major)),
  };
  for (const slot of ALL_SLOTS) {
    const shades = new Set([0, ...paletteShades(slot, theme), ...EXTRA_SHADES]);
    for (const shade of shades) {
      vars[colorVar(slot, shade)] =
        resolveColor(`${slot}${shade > 0 ? '+' : ''}${shade || ''}`, theme) ?? '';
    }
  }
  return vars;
}

function singleVar(font: string | undefined): string {
  if (font === '+body' || font === undefined) return 'var(--w-single-minor)';
  if (font === '+heading') return 'var(--w-single-major)';
  return String(singleLine(font));
}

const BORDER_STYLES: Record<Border['style'], string> = {
  single: 'solid',
  thick: 'solid',
  double: 'double',
  dotted: 'dotted',
  dashed: 'dashed',
  dotDash: 'dashed',
  triple: 'double',
  wave: 'solid',
  none: 'none',
};

/** How wide a border draws, in points: double lines need room for both. */
export function borderWidth(border: Border): number {
  return border.style === 'double' || border.style === 'triple'
    ? Math.max(border.width * 3, 2.25)
    : border.width;
}

export function borderCss(border: Border | undefined): string | null {
  if (!border || border.style === 'none') return null;
  return `${borderWidth(border)}pt ${BORDER_STYLES[border.style]} ${colorCss(border.color) ?? 'currentColor'}`;
}

export type Declarations = Record<string, string>;

/**
 * Borders set on one cell, which beat anything a table or its style says.
 * Important, because the table-wide rule for directly set borders is too.
 */
export function cellBorderStyle(borders: TableBorders): string {
  return (['top', 'bottom', 'left', 'right'] as const)
    .filter((side) => borders[side])
    .map((side) => `border-${side}: ${borderCss(borders[side]) ?? 'none'} !important;`)
    .join('');
}

/**
 * Borders set on a table as a whole: a flag per side for the document rules to
 * look for, with the line itself in a variable the cells pick up.
 */
export function tableBorderAttrs(borders: TableBorders): Record<string, string> {
  const out: Record<string, string> = {};
  const vars: string[] = [];
  for (const side of ['top', 'bottom', 'left', 'right', 'insideH', 'insideV'] as const) {
    if (!borders[side]) continue;
    out[`data-tb-${side.toLowerCase()}`] = '';
    vars.push(`--w-tb-${side.toLowerCase()}: ${borderCss(borders[side]) ?? 'none'}`);
  }
  if (vars.length) out.style = vars.join(';');
  return out;
}

/** Table-wide cell padding and the table's indent, for the document rules and the table itself. */
export function tableBoxStyle(
  margins: Partial<Record<'top' | 'bottom' | 'left' | 'right', number>> | null,
  indent: number,
): string {
  const parts = (['top', 'bottom', 'left', 'right'] as const).flatMap((side) => {
    const value = margins?.[side];
    return value === undefined ? [] : [`--w-cm-${side}: ${value}pt`];
  });
  if (indent) parts.push(`margin-left: ${indent}pt`);
  return parts.join(';');
}

/**
 * Paragraph formatting as declarations. `font` is the paragraph's font,
 * whose single line height `auto` spacing multiplies.
 */
export function paraDeclarations(props: ParaProps, font?: string): Declarations {
  const out: Declarations = {};
  if (props.align) out['text-align'] = props.align;
  if (props.align === 'justify') out['text-align-last'] = 'auto';
  if (props.indentLeft !== undefined) out['margin-left'] = `${props.indentLeft}pt`;
  if (props.indentRight !== undefined) out['margin-right'] = `${props.indentRight}pt`;
  if (props.indentFirst !== undefined) out['text-indent'] = `${props.indentFirst}pt`;
  if (props.spaceBefore !== undefined) out['margin-top'] = `${props.spaceBefore}pt`;
  if (props.spaceAfter !== undefined) out['margin-bottom'] = `${props.spaceAfter}pt`;
  if (props.line !== undefined) {
    const rule = props.lineRule ?? 'auto';
    if (rule === 'auto')
      out['line-height'] = `calc(var(--w-single, ${singleVar(font)}) * ${props.line})`;
    else if (rule === 'exact') out['line-height'] = `${props.line}pt`;
    else
      out['line-height'] = `max(${props.line}pt, calc(var(--w-single, ${singleVar(font)}) * 1em))`;
  }
  const shading = colorCss(props.shading);
  if (shading) out['background-color'] = shading;
  const borders = props.borders;
  if (borders) {
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      const css = borderCss(borders[side]);
      if (!css) continue;
      out[`border-${side}`] = css;
      out[`padding-${side}`] = `${borders[side]?.space ?? 0}pt`;
    }
  }
  if (props.pageBreakBefore) out['break-before'] = 'page';
  return out;
}

const UNDERLINES: Partial<Record<UnderlineStyle, Declarations>> = {
  double: { 'text-decoration-style': 'double' },
  thick: { 'text-decoration-thickness': '0.12em' },
  dotted: { 'text-decoration-style': 'dotted' },
  dottedHeavy: { 'text-decoration-style': 'dotted', 'text-decoration-thickness': '0.12em' },
  dash: { 'text-decoration-style': 'dashed' },
  dashHeavy: { 'text-decoration-style': 'dashed', 'text-decoration-thickness': '0.12em' },
  dashLong: { 'text-decoration-style': 'dashed' },
  dotDash: { 'text-decoration-style': 'dashed' },
  dotDotDash: { 'text-decoration-style': 'dotted' },
  wave: { 'text-decoration-style': 'wavy' },
  wavyDouble: { 'text-decoration-style': 'wavy' },
  wavyHeavy: { 'text-decoration-style': 'wavy', 'text-decoration-thickness': '0.12em' },
};

export function underlineDeclarations(style: UnderlineStyle, color?: string): Declarations {
  if (style === 'none') return { 'text-decoration-line': 'none' };
  const out: Declarations = {
    'text-decoration-line': 'underline',
    'text-decoration-skip-ink': 'none',
    ...UNDERLINES[style],
  };
  const css = colorCss(color);
  if (css) out['text-decoration-color'] = css;
  return out;
}

/** Superscript and subscript as Word draws them: two-thirds size, shifted without growing the line. */
export function vertAlignDeclarations(value: 'superscript' | 'subscript'): Declarations {
  return {
    'font-size': '66%',
    position: 'relative',
    top: value === 'superscript' ? '-0.5em' : '0.21em',
    'vertical-align': 'baseline',
  };
}

/** A box around text, which breaks with the line as Word's does. */
export function textBorderDeclarations(border: Border): Declarations {
  const css = borderCss(border);
  if (!css) return {};
  return {
    border: css,
    padding: `0 ${border.space}pt`,
    'box-decoration-break': 'clone',
    '-webkit-box-decoration-break': 'clone',
  };
}

/** A colour at `alpha`, theme colours included. */
function withAlpha(color: string, alpha: number): string {
  const css = colorCss(color) ?? '#000000';
  return alpha >= 1 ? css : `color-mix(in srgb, ${css} ${Math.round(alpha * 100)}%, transparent)`;
}

/**
 * Text effects. A shadow and a glow are both `text-shadow`, which a
 * nested span would replace, so each sets its own variable and every
 * effect draws both: text with a glow from its style and a direct shadow
 * shows the two.
 */
const EFFECTS_SHADOW = 'var(--w-shadow, 0 0 transparent), var(--w-glow, 0 0 transparent)';

export function textShadowDeclarations(shadow: TextShadow): Declarations {
  const radians = (shadow.angle * Math.PI) / 180;
  const pt = (value: number) => `${Math.round(value * 100) / 100}pt`;
  const x = pt(shadow.distance * Math.cos(radians));
  const y = pt(shadow.distance * Math.sin(radians));
  return {
    '--w-shadow': `${x} ${y} ${pt(shadow.blur)} ${withAlpha(shadow.color, shadow.alpha)}`,
    'text-shadow': EFFECTS_SHADOW,
  };
}

/** A glow: two soft shadows, the nearer one denser, as close as CSS comes to Word's. */
export function textGlowDeclarations(glow: TextGlow): Declarations {
  const color = withAlpha(glow.color, glow.alpha);
  return {
    '--w-glow': `0 0 ${glow.size / 2}pt ${color}, 0 0 ${glow.size}pt ${color}`,
    'text-shadow': EFFECTS_SHADOW,
  };
}

/** An outline over the letters' edges, drawn over the fill as Word draws it. */
export function textOutlineDeclarations(outline: TextOutline): Declarations {
  return { '-webkit-text-stroke': `${outline.width}pt ${colorCss(outline.color) ?? '#000000'}` };
}

export function runDeclarations(props: RunProps): Declarations {
  const out: Declarations = {};
  if (props.font) out['font-family'] = fontCss(props.font);
  if (props.size !== undefined) out['font-size'] = `${props.size}pt`;
  if (props.bold !== undefined) out['font-weight'] = props.bold ? '700' : '400';
  if (props.italic !== undefined) out['font-style'] = props.italic ? 'italic' : 'normal';
  const lines: string[] = [];
  if (props.underline && props.underline !== 'none') {
    Object.assign(out, underlineDeclarations(props.underline, props.underlineColor));
    lines.push('underline');
  }
  if (props.strike || props.dstrike) lines.push('line-through');
  if (lines.length) out['text-decoration-line'] = lines.join(' ');
  if (props.dstrike && !props.underline) out['text-decoration-style'] = 'double';
  const color = colorCss(props.color);
  if (color) out.color = color;
  const background = colorCss(props.highlight) ?? colorCss(props.shading);
  if (background) out['background-color'] = background;
  if (props.border) Object.assign(out, textBorderDeclarations(props.border));
  if (props.vertAlign) Object.assign(out, vertAlignDeclarations(props.vertAlign));
  if (props.caps) out['text-transform'] = 'uppercase';
  if (props.smallCaps) out['font-variant-caps'] = 'small-caps';
  if (props.spacing) out['letter-spacing'] = `${props.spacing}pt`;
  if (props.textOutline) Object.assign(out, textOutlineDeclarations(props.textOutline));
  if (props.shadow) Object.assign(out, textShadowDeclarations(props.shadow));
  if (props.glow) Object.assign(out, textGlowDeclarations(props.glow));
  return out;
}

export function inlineStyle(declarations: Declarations): string {
  return Object.entries(declarations)
    .map(([property, value]) => `${property}: ${value}`)
    .join('; ');
}

function rule(selector: string, declarations: Declarations): string {
  const body = inlineStyle(declarations);
  return body ? `${selector} { ${body}; }` : '';
}

/** A CSS string literal for an attribute selector. */
const literal = (value: string) => JSON.stringify(value);

/**
 * A stylesheet for a document's styles, scoped under `scope`. Each
 * paragraph style's rule carries its full resolved formatting, so a
 * paragraph needs only its style attribute and its direct formatting.
 */
export function styleSheet(styles: Styles, scope: string): string {
  const rules: string[] = [];
  for (const style of Object.values(styles.byId)) {
    if (style.type === 'paragraph') {
      const { para, run } = resolveParagraphStyle(styles, style.id);
      const declarations: Declarations = {
        '--w-single': singleVar(run.font),
        'margin-top': '0pt',
        'margin-bottom': '0pt',
        'margin-left': '0pt',
        'margin-right': '0pt',
        'text-indent': '0pt',
        'text-align': 'left',
        ...paraDeclarations(para, run.font),
        ...runDeclarations(run),
      };
      declarations['font-weight'] ??= '400';
      declarations['font-style'] ??= 'normal';
      rules.push(rule(`${scope} .w-p[data-style=${literal(style.id)}]`, declarations));
      if (para.contextualSpacing) {
        const same = `.w-p[data-style=${literal(style.id)}]`;
        rules.push(rule(`${scope} ${same}:has(+ ${same})`, { 'margin-bottom': '0pt' }));
        rules.push(rule(`${scope} ${same} + ${same}`, { 'margin-top': '0pt' }));
      }
    } else if (style.type === 'character') {
      const run = resolveCharacterStyle(styles, style.id);
      rules.push(rule(`${scope} [data-cstyle=${literal(style.id)}]`, runDeclarations(run)));
    } else {
      rules.push(...tableRules(styles, style.id, scope));
    }
  }
  return rules.filter(Boolean).join('\n');
}

/** The border a side of a cell takes: the table's edge on the outside, the inside line between. */
const CELL_SIDES = [
  ['top', 'insideH', ':first-child'],
  ['bottom', 'insideH', ':last-child'],
  ['left', 'insideV', ''],
  ['right', 'insideV', ''],
] as const;

/**
 * A table style's rules: its borders on the cells, its shading, and its
 * paragraph and run formatting on Normal paragraphs in them. Word lets a
 * table style override Normal but not the styles a paragraph is given.
 */
function tableRules(styles: Styles, id: string, scope: string): string[] {
  const { para, run, borders, shading } = resolveTableStyle(styles, id);
  const table = `${scope} table[data-style=${literal(id)}]`;
  const cell = `${table} > tbody > tr > :is(td, th)`;
  const rules: string[] = [];
  const inside: Declarations = {};
  const background = colorCss(shading);
  if (background) inside['background-color'] = background;
  for (const [side, between] of CELL_SIDES)
    inside[`border-${side}`] = borderCss(borders[between]) ?? 'none';
  rules.push(rule(cell, inside));
  for (const [side, , row] of CELL_SIDES) {
    const edge = borderCss(borders[side]) ?? 'none';
    const at =
      side === 'top' || side === 'bottom'
        ? `${table} > tbody > tr:where(${row}) > :is(td, th)`
        : `${cell}:where(:${side === 'left' ? 'first' : 'last'}-child)`;
    rules.push(rule(at, { [`border-${side}`]: edge }));
  }
  const font = run.font ?? resolveParagraphStyle(styles, 'Normal').run.font;
  const text = { ...paraDeclarations(para, font), ...runDeclarations(run) };
  rules.push(rule(`${table} .w-p[data-style="Normal"]`, text));
  rules.push(...tableRegionRules(styles, id, table));
  return rules;
}

const look = (name: string, on = true): string => `[data-look*='"${name}":${String(on)}']`;

/**
 * Where each region of a table style lands, weakest first as Word layers
 * them. The conditions sit in `:where()` so they add no weight and the order
 * alone decides: a header row wins over its first column, which wins over a band.
 * Bands count from the row after the header, and from the column after the first.
 */
const BANDED_ROWS = look('bandedRows');
// Rows standing in for page breaks don't count towards the bands.
const EVEN_ROW = ':nth-child(even of :not(.w-page-gap-row))';
const ODD_ROW = ':nth-child(odd of :not(.w-page-gap-row))';
const BANDED_COLUMNS = look('bandedColumns');
const REGION_CELLS: readonly (readonly [
  Exclude<TableRegion, 'wholeTable'>,
  condition: string,
  row: string,
  cell: string,
])[] = [
  ['band1Vert', `${BANDED_COLUMNS}${look('firstColumn')}`, '*', ':nth-child(even)'],
  ['band1Vert', `${BANDED_COLUMNS}${look('firstColumn', false)}`, '*', ':nth-child(odd)'],
  ['band2Vert', `${BANDED_COLUMNS}${look('firstColumn')}`, '*', ':nth-child(odd):not(:first-child)'],
  ['band2Vert', `${BANDED_COLUMNS}${look('firstColumn', false)}`, '*', ':nth-child(even)'],
  ['band1Horz', `${BANDED_ROWS}${look('firstRow')}`, EVEN_ROW, '*'],
  ['band1Horz', `${BANDED_ROWS}${look('firstRow', false)}`, ODD_ROW, '*'],
  ['band2Horz', `${BANDED_ROWS}${look('firstRow')}`, `${ODD_ROW}:not(:first-child)`, '*'],
  ['band2Horz', `${BANDED_ROWS}${look('firstRow', false)}`, EVEN_ROW, '*'],
  ['firstCol', look('firstColumn'), '*', ':first-child'],
  ['lastCol', look('lastColumn'), '*', ':last-child'],
  ['lastRow', look('lastRow'), ':last-child', '*'],
  ['firstRow', look('firstRow'), ':first-child', '*'],
];

/** The parts of a table style its Table Design options switch on and off. */
function tableRegionRules(styles: Styles, id: string, table: string): string[] {
  const rules: string[] = [];
  for (const [region, condition, row, cell] of REGION_CELLS) {
    const props = resolveTableRegion(styles, id, region);
    if (!props) continue;
    const at = `${table}:where(${condition}) > tbody > tr:where(${row}) > :is(td, th):where(${cell})`;
    const box: Declarations = {};
    const background = colorCss(props.shading);
    if (background) box['background-color'] = background;
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      const border = props.borders?.[side];
      if (border) box[`border-${side}`] = borderCss(border) ?? 'none';
    }
    rules.push(rule(at, box));
    const font = props.run?.font ?? resolveParagraphStyle(styles, 'Normal').run.font;
    rules.push(
      rule(`${at} .w-p[data-style="Normal"]`, {
        ...paraDeclarations(props.para ?? {}, font),
        ...runDeclarations(props.run ?? {}),
      }),
    );
  }
  return rules;
}

/** CSS for the root of a document: theme variables. */
export function themeCss(theme: Theme, scope: string): string {
  return rule(scope, themeVars(theme));
}
