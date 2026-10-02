import type { MarkSpec } from 'prosemirror-model';

import { normalizeHex } from '@/components/office/color';

import {
  colorCss,
  fontCss,
  inlineStyle,
  textBorderDeclarations,
  textGlowDeclarations,
  textOutlineDeclarations,
  textShadowDeclarations,
  underlineDeclarations,
  vertAlignDeclarations,
} from '../css';
import type { Border, TextGlow, TextOutline, TextShadow, UnderlineStyle } from '../types';

/**
 * Run formatting, one mark per property of `w:rPr`, so formatting from a
 * style can be overridden piece by piece (bold marks carry a value, so
 * text in a bold style can be made not bold). Marks listed first wrap
 * the ones after them in the DOM.
 */

const span = (style: string, attrs: Record<string, string> = {}) =>
  ['span', { ...attrs, style }, 0] as const;

/**
 * A mark whose attributes are an object, kept whole in a data attribute
 * so it copies and pastes within Writer.
 */
function objectMark<T extends object>(
  attr: string,
  keys: (keyof T & string)[],
  declarations: (value: T) => Record<string, string>,
): MarkSpec {
  return {
    attrs: Object.fromEntries(keys.map((key) => [key, {}])),
    parseDOM: [
      {
        tag: `span[${attr}]`,
        getAttrs: (dom) => {
          try {
            return JSON.parse(dom.getAttribute(attr) ?? '') as Record<string, unknown>;
          } catch {
            return false;
          }
        },
      },
    ],
    toDOM: (mark) =>
      span(inlineStyle(declarations(mark.attrs as T)), { [attr]: JSON.stringify(mark.attrs) }),
  };
}

/** `rgb()` and hex colours from pasted HTML, as `#rrggbb`. */
export function cssColorToHex(value: string): string | null {
  const rgb = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i.exec(
    value.trim(),
  );
  if (rgb) {
    const alpha = rgb[4] ? parseFloat(rgb[4]) / (rgb[4].endsWith('%') ? 100 : 1) : 1;
    if (alpha === 0) return null;
    return `#${[rgb[1], rgb[2], rgb[3]].map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
  }
  return normalizeHex(value);
}

/** Pasted font sizes to points; relative sizes are ignored. */
export function cssSizeToPt(value: string): number | null {
  const match = /^([\d.]+)(pt|px)$/.exec(value.trim());
  if (!match?.[1]) return null;
  const size = Number(match[1]) * (match[2] === 'px' ? 0.75 : 1);
  return Number.isFinite(size) && size > 0 ? Math.round(size * 2) / 2 : null;
}

const firstFamily = (value: string) =>
  value
    .split(',')[0]
    ?.trim()
    .replace(/^["']|["']$/g, '') ?? '';

export const marks = {
  link: {
    attrs: { href: { default: '' }, anchor: { default: null }, title: { default: null } },
    inclusive: false,
    parseDOM: [
      {
        tag: 'a[href]',
        getAttrs: (dom) => {
          const href = dom.getAttribute('href') ?? '';
          return href.startsWith('#')
            ? { href: '', anchor: href.slice(1), title: dom.getAttribute('title') }
            : { href, title: dom.getAttribute('title') };
        },
      },
    ],
    toDOM: (mark) => {
      const { href, anchor, title } = mark.attrs as {
        href: string;
        anchor: string | null;
        title: string | null;
      };
      return [
        'a',
        { href: anchor ? `#${anchor}` : href, title, class: 'w-link', rel: 'noopener noreferrer' },
        0,
      ];
    },
  },

  comment: {
    attrs: { id: {} },
    inclusive: false,
    excludes: '',
    parseDOM: [
      { tag: 'span[data-comment]', getAttrs: (dom) => ({ id: dom.getAttribute('data-comment') }) },
    ],
    toDOM: (mark) => ['span', { class: 'w-comment', 'data-comment': String(mark.attrs.id) }, 0],
  },

  insertion: {
    attrs: { author: { default: '' }, date: { default: '' }, id: { default: '' } },
    inclusive: true,
    parseDOM: [
      {
        tag: 'ins',
        getAttrs: (dom) => ({
          author: dom.getAttribute('data-author') ?? '',
          date: dom.getAttribute('datetime') ?? '',
          id: dom.getAttribute('data-id') ?? '',
        }),
      },
    ],
    toDOM: (mark) => {
      const { author, date, id } = mark.attrs as { author: string; date: string; id: string };
      return ['ins', { class: 'w-ins', 'data-author': author, datetime: date, 'data-id': id }, 0];
    },
  },

  deletion: {
    attrs: { author: { default: '' }, date: { default: '' }, id: { default: '' } },
    inclusive: false,
    parseDOM: [
      {
        tag: 'del',
        getAttrs: (dom) => ({
          author: dom.getAttribute('data-author') ?? '',
          date: dom.getAttribute('datetime') ?? '',
          id: dom.getAttribute('data-id') ?? '',
        }),
      },
    ],
    toDOM: (mark) => {
      const { author, date, id } = mark.attrs as { author: string; date: string; id: string };
      return ['del', { class: 'w-del', 'data-author': author, datetime: date, 'data-id': id }, 0];
    },
  },

  char_style: {
    attrs: { id: {} },
    parseDOM: [
      { tag: 'span[data-cstyle]', getAttrs: (dom) => ({ id: dom.getAttribute('data-cstyle') }) },
    ],
    toDOM: (mark) => ['span', { 'data-cstyle': String(mark.attrs.id) }, 0],
  },

  // Ahead of the other formatting, so one box wraps text formatted in parts.
  text_border: {
    attrs: { style: {}, width: {}, color: {}, space: {} },
    parseDOM: [
      {
        tag: 'span[data-border]',
        getAttrs: (dom) => {
          try {
            return JSON.parse(dom.getAttribute('data-border') ?? '') as Record<string, unknown>;
          } catch {
            return false;
          }
        },
      },
    ],
    toDOM: (mark) => {
      const border = mark.attrs as Border;
      return span(inlineStyle(textBorderDeclarations(border)), {
        'data-border': JSON.stringify(border),
      });
    },
  },

  font: {
    attrs: { family: {} },
    parseDOM: [
      {
        style: 'font-family',
        getAttrs: (value) => {
          const family = firstFamily(value);
          return family && !/^(inherit|initial|var\()/.test(family) ? { family } : false;
        },
      },
    ],
    toDOM: (mark) =>
      span(`font-family: ${fontCss(String(mark.attrs.family))}`, {
        'data-font': String(mark.attrs.family),
      }),
  },

  size: {
    attrs: { pt: {} },
    parseDOM: [
      {
        style: 'font-size',
        getAttrs: (value) => {
          const pt = cssSizeToPt(value);
          return pt ? { pt } : false;
        },
      },
    ],
    toDOM: (mark) => span(`font-size: ${Number(mark.attrs.pt)}pt`),
  },

  bold: {
    attrs: { value: { default: true } },
    parseDOM: [
      { tag: 'strong' },
      { tag: 'span[data-bold]', attrs: { value: false } },
      {
        tag: 'b',
        getAttrs: (dom) =>
          /font-weight:\s*(normal|[1-4]00)/.test(dom.getAttribute('style') ?? '') ? false : null,
      },
      {
        style: 'font-weight',
        getAttrs: (value) => (/^(bold|bolder|[6-9]00)$/.test(value) ? null : false),
      },
    ],
    toDOM: (mark) =>
      mark.attrs.value ? ['strong', 0] : span('font-weight: 400', { 'data-bold': 'false' }),
  },

  italic: {
    attrs: { value: { default: true } },
    parseDOM: [
      { tag: 'em' },
      { tag: 'span[data-italic]', attrs: { value: false } },
      {
        tag: 'i',
        getAttrs: (dom) =>
          /font-style:\s*normal/.test(dom.getAttribute('style') ?? '') ? false : null,
      },
      { style: 'font-style=italic' },
    ],
    toDOM: (mark) =>
      mark.attrs.value ? ['em', 0] : span('font-style: normal', { 'data-italic': 'false' }),
  },

  underline: {
    attrs: { style: { default: 'single' }, color: { default: null } },
    parseDOM: [
      { tag: 'u' },
      {
        tag: 'span[data-underline]',
        getAttrs: (dom) => ({
          style: dom.getAttribute('data-underline'),
          color: dom.getAttribute('data-underline-color'),
        }),
      },
      {
        style: 'text-decoration',
        getAttrs: (value) => (value.includes('underline') ? null : false),
      },
      {
        style: 'text-decoration-line',
        getAttrs: (value) => (value.includes('underline') ? null : false),
      },
    ],
    toDOM: (mark) => {
      const { style, color } = mark.attrs as { style: UnderlineStyle; color: string | null };
      const attrs: Record<string, string> = { 'data-underline': style };
      if (color) attrs['data-underline-color'] = color;
      return span(inlineStyle(underlineDeclarations(style, color ?? undefined)), attrs);
    },
  },

  strike: {
    parseDOM: [
      { tag: 's' },
      { tag: 'strike' },
      {
        style: 'text-decoration',
        getAttrs: (value) => (value.includes('line-through') ? null : false),
      },
      {
        style: 'text-decoration-line',
        getAttrs: (value) => (value.includes('line-through') ? null : false),
      },
    ],
    toDOM: () => ['s', 0],
  },

  dstrike: {
    parseDOM: [{ tag: 'span[data-dstrike]' }],
    toDOM: () =>
      span('text-decoration-line: line-through; text-decoration-style: double', {
        'data-dstrike': 'true',
      }),
  },

  color: {
    attrs: { value: {} },
    parseDOM: [
      { tag: 'span[data-color]', getAttrs: (dom) => ({ value: dom.getAttribute('data-color') }) },
      {
        style: 'color',
        getAttrs: (value) => {
          const hex = cssColorToHex(value);
          return hex ? { value: hex } : false;
        },
      },
    ],
    toDOM: (mark) => {
      const value = String(mark.attrs.value);
      // Automatic is the page's text colour, not the colour a style gives.
      const css = colorCss(value) ?? (value === 'auto' ? 'var(--w-auto-color, #000)' : 'inherit');
      return span(`color: ${css}`, { 'data-color': value });
    },
  },

  shading: {
    attrs: { value: {} },
    parseDOM: [
      {
        tag: 'span[data-shading]',
        getAttrs: (dom) => ({ value: dom.getAttribute('data-shading') }),
      },
      // Only spans: paragraphs and table cells carry their own shading.
      {
        tag: 'span',
        getAttrs: (dom) => {
          const hex = cssColorToHex(dom.style.backgroundColor);
          return hex && hex !== '#ffffff' ? { value: hex } : false;
        },
      },
    ],
    toDOM: (mark) => {
      const value = String(mark.attrs.value);
      return span(`background-color: ${colorCss(value) ?? 'transparent'}`, {
        'data-shading': value,
      });
    },
  },

  highlight: {
    attrs: { value: {} },
    parseDOM: [
      {
        tag: 'mark',
        getAttrs: (dom) => ({ value: dom.getAttribute('data-highlight') ?? '#ffff00' }),
      },
    ],
    toDOM: (mark) => {
      const value = String(mark.attrs.value);
      return [
        'mark',
        { class: 'w-highlight', 'data-highlight': value, style: `background-color: ${value}` },
        0,
      ];
    },
  },

  vert_align: {
    attrs: { value: {} },
    excludes: 'vert_align',
    parseDOM: [
      {
        tag: 'sup',
        getAttrs: (dom) => (dom.hasAttribute('data-footnote') ? false : { value: 'superscript' }),
      },
      { tag: 'sub', attrs: { value: 'subscript' } },
      { style: 'vertical-align=super', attrs: { value: 'superscript' } },
      { style: 'vertical-align=sub', attrs: { value: 'subscript' } },
    ],
    toDOM: (mark) => {
      const value = mark.attrs.value as 'superscript' | 'subscript';
      return [
        value === 'superscript' ? 'sup' : 'sub',
        { style: inlineStyle(vertAlignDeclarations(value)) },
        0,
      ];
    },
  },

  caps: {
    parseDOM: [{ style: 'text-transform=uppercase' }],
    toDOM: () => span('text-transform: uppercase'),
  },

  small_caps: {
    parseDOM: [{ style: 'font-variant=small-caps' }, { style: 'font-variant-caps=small-caps' }],
    toDOM: () => span('font-variant-caps: small-caps'),
  },

  hidden: {
    parseDOM: [{ tag: 'span.w-hidden' }],
    toDOM: () => ['span', { class: 'w-hidden' }, 0],
  },

  char_spacing: {
    attrs: { pt: {} },
    parseDOM: [
      {
        style: 'letter-spacing',
        getAttrs: (value) => {
          const pt = /^(-?[\d.]+)pt$/.exec(value)?.[1] ?? /^(-?[\d.]+)px$/.exec(value)?.[1];
          if (!pt) return false;
          const points = Number(pt) * (value.endsWith('px') ? 0.75 : 1);
          return points ? { pt: points } : false;
        },
      },
    ],
    toDOM: (mark) => span(`letter-spacing: ${Number(mark.attrs.pt)}pt`),
  },

  text_outline: objectMark<TextOutline>(
    'data-outline',
    ['width', 'color'],
    textOutlineDeclarations,
  ),

  text_shadow: objectMark<TextShadow>(
    'data-shadow',
    ['color', 'alpha', 'blur', 'distance', 'angle'],
    textShadowDeclarations,
  ),

  text_glow: objectMark<TextGlow>('data-glow', ['color', 'alpha', 'size'], textGlowDeclarations),
} satisfies Record<string, MarkSpec>;
