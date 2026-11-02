import {
  parseThemeColor,
  resolveColor,
  themeColor,
  type ThemeSlot,
} from '@/components/office/color';

import type { Theme } from '../../shared/model/types';

import { attr, type AttrValue } from './xml';

/**
 * Colours as Word writes them: the hex it shows in `w:val` (or `w:fill`),
 * and for a theme colour its slot with a tint or shade byte, so the text
 * follows the theme when it changes, as Word's own colours do.
 */

/** The attributes a colour is spread over, which differ between `w:color` and `w:shd`. */
export interface ColorNames {
  value: string;
  theme: string;
  tint: string;
  shade: string;
}

export const COLOR: ColorNames = {
  value: 'w:val',
  theme: 'w:themeColor',
  tint: 'w:themeTint',
  shade: 'w:themeShade',
};

/** For underlines and borders, whose colour sits beside their `w:val`. */
export const LINE_COLOR: ColorNames = { ...COLOR, value: 'w:color' };

export const FILL: ColorNames = {
  value: 'w:fill',
  theme: 'w:themeFill',
  tint: 'w:themeFillTint',
  shade: 'w:themeFillShade',
};

/** Word's names for the dark and light slots, which it also writes as text1 and background1. */
export const WORD_SLOTS: Record<string, ThemeSlot> = {
  dark1: 'text1',
  light1: 'background1',
  dark2: 'text2',
  light2: 'background2',
};

const byte = (percent: number) =>
  Math.round(255 * (1 - Math.abs(percent) / 100))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

/** A hex colour as Word writes it: six upper-case digits, no `#`. */
export const wordHex = (hex: string): string => hex.replace('#', '').toUpperCase();

export function colorAttrs(
  color: string | undefined,
  theme: Theme,
  names: ColorNames = COLOR,
): Record<string, AttrValue> {
  if (!color) return {};
  if (color === 'auto') return { [names.value]: 'auto' };
  const hex = resolveColor(color, theme);
  const ref = parseThemeColor(color);
  const attrs: Record<string, AttrValue> = { [names.value]: hex ? wordHex(hex) : 'auto' };
  if (ref) {
    attrs[names.theme] = ref.slot;
    if (ref.shade > 0) attrs[names.tint] = byte(ref.shade);
    if (ref.shade < 0) attrs[names.shade] = byte(ref.shade);
  }
  return attrs;
}

/** DrawingML's names for the theme slots, in `a:schemeClr`. */
export const SCHEME: Record<ThemeSlot, string> = {
  background1: 'bg1',
  text1: 'tx1',
  background2: 'bg2',
  text2: 'tx2',
  accent1: 'accent1',
  accent2: 'accent2',
  accent3: 'accent3',
  accent4: 'accent4',
  accent5: 'accent5',
  accent6: 'accent6',
  hyperlink: 'hlink',
  followedHyperlink: 'folHlink',
};

/**
 * A colour for a drawing (a picture's outline, a text box's fill): a
 * scheme colour made lighter or darker by luminance, as Word's pickers
 * write them there, else an RGB one.
 */
export function drawingColor(color: string, theme: Theme): string {
  const ref = parseThemeColor(color);
  if (ref) {
    const { shade } = ref;
    const mods =
      shade > 0
        ? `<a:lumMod val="${(100 - shade) * 1000}"/><a:lumOff val="${shade * 1000}"/>`
        : shade < 0
          ? `<a:lumMod val="${(100 + shade) * 1000}"/>`
          : '';
    return `<a:schemeClr val="${SCHEME[ref.slot]}">${mods}</a:schemeClr>`;
  }
  const hex = resolveColor(color, theme) ?? '#000000';
  return `<a:srgbClr val="${wordHex(hex)}"/>`;
}

/** How much lighter or darker a tint or shade byte makes a theme colour, in whole percent. */
const percent = (value: string) => Math.round((1 - parseInt(value, 16) / 255) * 100);

export function readColor(node: Element | undefined, names: ColorNames = COLOR) {
  if (!node) return undefined;
  const slot = attr(node, names.theme);
  if (slot) {
    const tint = attr(node, names.tint);
    const shade = attr(node, names.shade);
    const amount = tint ? percent(tint) : shade ? -percent(shade) : 0;
    return themeColor(WORD_SLOTS[slot] ?? (slot as ThemeSlot), amount);
  }
  const value = attr(node, names.value);
  if (!value) return undefined;
  if (value === 'auto') return 'auto';
  return /^[0-9a-f]{6}$/i.test(value) ? `#${value.toLowerCase()}` : undefined;
}

/** A drawing's colour element back to a colour. */
export function readDrawingColor(fill: Element | undefined): string | undefined {
  if (!fill) return undefined;
  const rgb = Array.from(fill.children).find((node) => node.localName === 'srgbClr');
  if (rgb) return `#${(rgb.getAttribute('val') ?? '000000').toLowerCase()}`;
  const scheme = Array.from(fill.children).find((node) => node.localName === 'schemeClr');
  if (!scheme) return undefined;
  const name = scheme.getAttribute('val') ?? 'tx1';
  const slot = (Object.keys(SCHEME) as ThemeSlot[]).find((key) => SCHEME[key] === name);
  const mod = Array.from(scheme.children).find((node) => node.localName === 'lumMod');
  const off = Array.from(scheme.children).find((node) => node.localName === 'lumOff');
  const lighter = off ? Number(off.getAttribute('val')) / 1000 : 0;
  const darker = !off && mod ? 100 - Number(mod.getAttribute('val')) / 1000 : 0;
  const alias: Record<string, ThemeSlot> = {
    dk1: 'text1',
    lt1: 'background1',
    dk2: 'text2',
    lt2: 'background2',
  };
  return themeColor(slot ?? alias[name] ?? 'text1', Math.round(lighter - darker));
}
