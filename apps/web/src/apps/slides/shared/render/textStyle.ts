/**
 * How text's model becomes CSS, shared by the drawn slide and the text
 * editor so that clicking into a box doesn't move a single letter.
 */
import type { CSSProperties } from 'react';

import { colorHex, fontName } from '../model/resolve';
import type { Bullet, LevelStyle, Master, ParaProps, RunProps, Spacing } from '../model/types';

import { fontStack } from './fonts';

/** Line height at 100%, near PowerPoint's for Calibri and Arial. */
const SINGLE = 1.2;

export function spacingCss(spacing: Spacing | undefined, scale = 1): string | undefined {
  if (!spacing) return undefined;
  return 'pts' in spacing ? `${spacing.pts * scale}px` : `${(spacing.pct / 100) * SINGLE}em`;
}

export function lineHeightCss(
  spacing: Spacing | undefined,
  reduction = 0,
): string | number | undefined {
  if (!spacing) return SINGLE * (1 - reduction);
  return 'pts' in spacing
    ? `${spacing.pts}px`
    : Math.max(0.5, ((spacing.pct - reduction * 100) / 100) * SINGLE);
}

export function runCss(props: RunProps, master: Master): CSSProperties {
  const css: CSSProperties = {};
  if (props.font) css.fontFamily = fontStack(fontName(props.font, master));
  if (props.size !== undefined) css.fontSize = `${props.size}px`;
  if (props.bold !== undefined) css.fontWeight = props.bold ? 700 : 400;
  if (props.italic !== undefined) css.fontStyle = props.italic ? 'italic' : 'normal';
  const decoration = [props.underline && 'underline', props.strike && 'line-through']
    .filter(Boolean)
    .join(' ');
  if (decoration) css.textDecoration = decoration;
  if (props.color) css.color = colorHex(props.color, master);
  if (props.highlight) css.backgroundColor = colorHex(props.highlight, master);
  if (props.baseline) {
    css.fontSize = props.size !== undefined ? `${props.size * 0.66}px` : '0.66em';
    css.verticalAlign = props.baseline > 0 ? 'super' : 'sub';
    css.lineHeight = 0;
  }
  return css;
}

export const NUMBER_SCHEMES: Record<string, (n: number) => string> = {
  arabicPeriod: (n) => `${n}.`,
  arabicParenR: (n) => `${n})`,
  alphaLcPeriod: (n) => `${letters(n)}.`,
  alphaUcPeriod: (n) => `${letters(n).toUpperCase()}.`,
  alphaLcParenR: (n) => `${letters(n)})`,
  romanLcPeriod: (n) => `${roman(n)}.`,
  romanUcPeriod: (n) => `${roman(n).toUpperCase()}.`,
};

function letters(n: number): string {
  let out = '';
  for (let at = n; at > 0; at = Math.floor((at - 1) / 26))
    out = String.fromCharCode(97 + ((at - 1) % 26)) + out;
  return out;
}

function roman(n: number): string {
  const table: [number, string][] = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let rest = n;
  let out = '';
  for (const [value, text] of table) {
    while (rest >= value) {
      out += text;
      rest -= value;
    }
  }
  return out;
}

export interface ParaStyle {
  css: CSSProperties & Record<`--${string}`, string | number>;
  /** The bullet's text, a number's worked out by `numberBullets`. */
  bullet?: Bullet;
}

/** What a paragraph draws as, given the style it inherits and its own settings. */
export function paraCss(
  own: ParaProps,
  style: LevelStyle,
  master: Master,
  first: boolean,
  lineReduction = 0,
): ParaStyle {
  const merged: ParaProps = { ...style, ...own };
  const marL = merged.marL ?? 0;
  const indent = merged.indent ?? 0;
  const bullet = merged.bullet?.type === 'none' ? undefined : merged.bullet;
  const css: ParaStyle['css'] = {
    ...runCss(style, master),
    textAlign:
      merged.align === 'ctr'
        ? 'center'
        : merged.align === 'r'
          ? 'right'
          : merged.align === 'just'
            ? 'justify'
            : 'left',
    paddingLeft: `${marL}px`,
    textIndent: `${indent}px`,
    lineHeight: lineHeightCss(merged.lineSpacing, lineReduction),
    marginTop: first ? 0 : spacingCss(merged.spaceBefore),
    marginBottom: spacingCss(merged.spaceAfter),
  };
  if (bullet) {
    css['--bullet-width'] = `${Math.max(0, -indent)}px`;
    if (bullet.type === 'char') {
      if (bullet.font) css['--bullet-font'] = fontStack(fontName(bullet.font, master));
      if (bullet.color) css['--bullet-color'] = colorHex(bullet.color, master);
      if (bullet.size) css['--bullet-size'] = `${bullet.size}%`;
    }
  }
  return { css, ...(bullet ? { bullet } : {}) };
}

/**
 * The text each paragraph's bullet shows: numbers count on through
 * paragraphs at the same level, and start again after anything else.
 */
export function bulletTexts(
  paras: readonly { level: number; bullet: Bullet | undefined }[],
): (string | undefined)[] {
  const counters: (number | undefined)[] = [];
  return paras.map(({ level, bullet }) => {
    counters.length = Math.min(counters.length, level + 1);
    if (bullet?.type !== 'num') {
      counters[level] = undefined;
      return bullet?.type === 'char' ? bullet.char : undefined;
    }
    const next = counters[level] === undefined ? (bullet.start ?? 1) : (counters[level] ?? 0) + 1;
    counters[level] = next;
    return (NUMBER_SCHEMES[bullet.scheme] ?? NUMBER_SCHEMES.arabicPeriod)?.(next);
  });
}
