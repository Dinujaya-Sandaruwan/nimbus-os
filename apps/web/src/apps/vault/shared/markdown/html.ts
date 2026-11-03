/**
 * Raw HTML in a note. It's never put on the page as HTML: an inert parser reads
 * it, and only allowed tags and checked attributes come out as plain data for
 * the reader to draw. So scripts, event attributes and remote frames have
 * nowhere to go, however the source is written.
 */
import { pixels, safeStyle, type SafeStyle } from './html-attrs';
import { safeHref } from './inline';

export type HtmlNode =
  | { kind: 'text'; text: string }
  | {
      kind: 'element';
      tag: string;
      style?: SafeStyle;
      href?: string;
      title?: string;
      colSpan?: number;
      rowSpan?: number;
      start?: number;
      open?: boolean;
      children: HtmlNode[];
    }
  | { kind: 'image'; src: string; alt: string; width: number | null; height: number | null }
  /** A frame or player: not loaded, only offered as a link. */
  | { kind: 'frame'; src: string };

const KEPT = new Set(
  (
    'div span p br hr h1 h2 h3 h4 h5 h6 b strong i em u s del ins mark small sub sup kbd code pre ' +
    'abbr blockquote ul ol li dl dt dd table thead tbody tfoot tr th td caption details summary ' +
    'figure figcaption a'
  ).split(' '),
);

/** Removed along with everything inside them. */
const DROPPED = new Set(
  (
    'script style template noscript head title meta link base svg math applet frameset frame ' +
    'noframes textarea select input button form'
  ).split(' '),
);

const FRAMES: Record<string, string> = {
  iframe: 'src',
  video: 'src',
  audio: 'src',
  embed: 'src',
  object: 'data',
};

/** Whitespace in these is only source formatting, and React objects to it in tables. */
const STRUCTURAL = new Set('table thead tbody tfoot tr ul ol dl'.split(' '));

const ALIGNABLE = new Set('div p h1 h2 h3 h4 h5 h6 td th'.split(' '));

/** Web images and paths inside the vault; any other scheme isn't an image we'd load. */
function imageSource(src: string): string | null {
  const value = src.trim();
  if (!value) return null;
  if (value.startsWith('//')) return `https:${value}`;
  if (/^https?:/i.test(value)) return value;
  return /^[a-z][a-z0-9+.-]*:/i.test(value) ? null : value;
}

function number(value: string | null): number | undefined {
  const parsed = Number(value);
  return value && Number.isInteger(parsed) && parsed >= 0 && parsed < 10000 ? parsed : undefined;
}

function convertElement(element: Element): HtmlNode[] {
  const tag = element.localName;
  if (DROPPED.has(tag)) return [];

  if (tag === 'img') {
    const src = imageSource(element.getAttribute('src') ?? '');
    return src
      ? [
          {
            kind: 'image',
            src,
            alt: element.getAttribute('alt') ?? '',
            width: pixels(element.getAttribute('width') ?? undefined),
            height: pixels(element.getAttribute('height') ?? undefined),
          },
        ]
      : [];
  }

  const frameAttribute = FRAMES[tag];
  if (frameAttribute) {
    const raw = element.getAttribute(frameAttribute)?.trim() ?? '';
    const src = safeHref(raw.startsWith('//') ? `https:${raw}` : raw);
    return src ? [{ kind: 'frame', src }] : [];
  }

  const children = convertChildren(element);
  // Sections, headers and unknown tags have no look of their own: keep what they hold.
  if (!KEPT.has(tag) && tag !== 'center' && tag !== 'font') return children;

  let style = safeStyle(element.getAttribute('style') ?? undefined);
  const align = element.getAttribute('align')?.toLowerCase();
  if (ALIGNABLE.has(tag) && align && /^(left|right|center|justify)$/.test(align)) {
    style = { ...style, textAlign: align };
  }
  if (tag === 'center') style = { ...style, textAlign: 'center' };
  const fontColour = tag === 'font' && element.getAttribute('color');
  if (fontColour) style = { ...safeStyle(`color:${fontColour}`), ...style };

  const href = tag === 'a' ? safeHref(element.getAttribute('href')?.trim() ?? '') : null;
  const name = tag === 'center' ? 'div' : tag === 'font' || (tag === 'a' && !href) ? 'span' : tag;

  return [
    {
      kind: 'element',
      tag: name,
      children,
      ...(style && { style }),
      ...(href && { href }),
      ...(element.hasAttribute('title') && { title: element.getAttribute('title') ?? '' }),
      ...(number(element.getAttribute('colspan')) && {
        colSpan: number(element.getAttribute('colspan')),
      }),
      ...(number(element.getAttribute('rowspan')) && {
        rowSpan: number(element.getAttribute('rowspan')),
      }),
      ...(tag === 'ol' &&
        number(element.getAttribute('start')) !== undefined && {
          start: number(element.getAttribute('start')),
        }),
      ...(tag === 'details' && element.hasAttribute('open') && { open: true }),
    },
  ];
}

function convertChildren(parent: Element): HtmlNode[] {
  const nodes: HtmlNode[] = [];
  for (const child of parent.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent ?? '';
      if (text.trim() || !STRUCTURAL.has(parent.localName)) nodes.push({ kind: 'text', text });
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      nodes.push(...convertElement(child as Element));
    }
  }
  return nodes;
}

/** What's left of some raw HTML once it's safe to draw. Nothing visible comes back empty. */
export function sanitizeHtml(raw: string): HtmlNode[] {
  // A document from DOMParser has no browsing context: nothing in it runs or loads.
  const body = new DOMParser().parseFromString(raw, 'text/html').body;
  const nodes = convertChildren(body);
  return nodes.some((node) => node.kind !== 'text' || node.text.trim()) ? nodes : [];
}

const NAMES = (
  'address article aside blockquote body caption center col colgroup dd details dialog dir div ' +
  'dl dt fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hr ' +
  'html iframe legend li link main menu meta nav noframes ol optgroup option p param search ' +
  'section summary table tbody td tfoot th thead title tr track ul'
).replace(/ /g, '|');

const BLOCK_TAG = new RegExp(`^ {0,3}</?(${NAMES})(\\s|/?>|$)`, 'i');
const RAW_TEXT = /^ {0,3}<(script|style|pre|textarea)(\s|>|$)/i;
const COMMENT = /^ {0,3}<!--/;

/**
 * Tags that only count as a block when alone on their line. They have to be real
 * HTML names, so a line that just says <T> or <Name> stays as text.
 */
const LONE_NAMES = (
  'a abbr audio b big br button code del em embed font i img input ins kbd mark object s select ' +
  'small span strike strong sub sup textarea u video'
).replace(/ /g, '|');
const LONE_TAG = new RegExp(`^ {0,3}</?(${LONE_NAMES})(\\s+[a-zA-Z][^<>]*)?\\s*/?>\\s*$`, 'i');

/** Whether a line ends the paragraph above it. A lone tag doesn't, as in CommonMark. */
export function htmlInterrupts(line: string): boolean {
  return COMMENT.test(line) || RAW_TEXT.test(line) || BLOCK_TAG.test(line);
}

/**
 * If raw HTML starts on this line, how to find where it ends: a pattern for the
 * line that closes it, or a blank line for everything else.
 */
export function htmlBlockEnd(line: string): RegExp | 'blank' | null {
  if (COMMENT.test(line)) return /-->/;
  const raw = RAW_TEXT.exec(line);
  if (raw) return new RegExp(`</${raw[1] ?? ''}\\s*>`, 'i');
  return BLOCK_TAG.test(line) || LONE_TAG.test(line) ? 'blank' : null;
}
