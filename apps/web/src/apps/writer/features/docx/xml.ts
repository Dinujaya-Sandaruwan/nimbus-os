/**
 * Writing and reading the XML a Word document is made of. Written parts
 * are built as strings; read ones are parsed with the browser's
 * DOMParser and walked by namespace, whatever prefixes the file uses.
 */

export const NS = {
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  pic: 'http://schemas.openxmlformats.org/drawingml/2006/picture',
  wps: 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape',
  m: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
  mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006',
  w14: 'http://schemas.microsoft.com/office/word/2010/wordml',
  w15: 'http://schemas.microsoft.com/office/word/2012/wordml',
  v: 'urn:schemas-microsoft-com:vml',
  o: 'urn:schemas-microsoft-com:office:office',
  rel: 'http://schemas.openxmlformats.org/package/2006/relationships',
  ct: 'http://schemas.openxmlformats.org/package/2006/content-types',
  cp: 'http://schemas.openxmlformats.org/package/2006/metadata/core-properties',
  dc: 'http://purl.org/dc/elements/1.1/',
  dcterms: 'http://purl.org/dc/terms/',
  xsi: 'http://www.w3.org/2001/XMLSchema-instance',
  ep: 'http://schemas.openxmlformats.org/officeDocument/2006/extended-properties',
} as const;

export type Prefix = keyof typeof NS;

export const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';

/** The `xmlns:` declarations for the prefixes a part uses. */
export const xmlns = (...prefixes: Prefix[]): Record<string, string> =>
  Object.fromEntries(prefixes.map((prefix) => [`xmlns:${prefix}`, NS[prefix]]));

export const escapeXml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // Characters XML 1.0 can't hold at all.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '');

export type AttrValue = string | number | boolean | null | undefined;
export type Markup = string | null | undefined | false | readonly Markup[];

/** Joins markup, dropping what's left out. */
export function join(children: readonly Markup[]): string {
  let out = '';
  for (const child of children) {
    if (!child) continue;
    out += typeof child === 'string' ? child : join(child);
  }
  return out;
}

/**
 * An element as markup. Attributes left out (null or undefined) aren't
 * written; `true` is written as `1`, `false` as `0`. Children are markup
 * already; text goes through `escapeXml`.
 */
export function el(name: string, attrs: Record<string, AttrValue> = {}, ...children: Markup[]) {
  let open = `<${name}`;
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    const text = typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
    open += ` ${key}="${escapeXml(text)}"`;
  }
  const body = join(children);
  return body ? `${open}>${body}</${name}>` : `${open}/>`;
}

/** An element whose only attribute is `w:val`, as most of Word's properties are. */
export const val = (name: string, value: AttrValue) => el(name, { 'w:val': value });

/** A whole part: the XML declaration, then its root. */
export const part = (root: string): string => XML_HEADER + root;

export function parseXml(text: string): Document {
  return new DOMParser().parseFromString(text, 'application/xml');
}

function split(name: string): [string, string] {
  const colon = name.indexOf(':');
  const prefix = name.slice(0, colon) as Prefix;
  return [NS[prefix], name.slice(colon + 1)];
}

const matches = (node: Element, ns: string, local: string) =>
  node.localName === local && node.namespaceURI === ns;

/** The element's children named `name` (e.g. `w:p`); all its element children without one. */
export function kids(parent: Element | null | undefined, name?: string): Element[] {
  if (!parent) return [];
  const all = Array.from(parent.children);
  if (!name) return all;
  const [ns, local] = split(name);
  return all.filter((node) => matches(node, ns, local));
}

export function kid(parent: Element | null | undefined, name: string): Element | undefined {
  if (!parent) return undefined;
  const [ns, local] = split(name);
  for (const node of Array.from(parent.children)) if (matches(node, ns, local)) return node;
  return undefined;
}

/** The first element named `name` anywhere under `parent`. */
export function find(parent: Element | Document | null | undefined, name: string) {
  if (!parent) return undefined;
  const [ns, local] = split(name);
  return parent.getElementsByTagNameNS(ns, local)[0];
}

export function findAll(parent: Element | Document | null | undefined, name: string): Element[] {
  if (!parent) return [];
  const [ns, local] = split(name);
  return Array.from(parent.getElementsByTagNameNS(ns, local));
}

/** An attribute such as `w:val`, or null when it isn't there. */
export function attr(node: Element | null | undefined, name: string): string | null {
  if (!node) return null;
  if (!name.includes(':')) return node.getAttribute(name);
  const [ns, local] = split(name);
  return node.hasAttributeNS(ns, local) ? node.getAttributeNS(ns, local) : null;
}

export const isName = (node: Element, name: string): boolean => {
  const [ns, local] = split(name);
  return matches(node, ns, local);
};

/** A numeric attribute, or undefined when it's missing or not a number. */
export function numAttr(node: Element | null | undefined, name: string): number | undefined {
  const value = attr(node, name);
  if (value === null) return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

/**
 * An on/off property such as `w:b`: on when present, unless its `w:val`
 * turns it off; undefined when absent.
 */
export function onOff(parent: Element | null | undefined, name: string): boolean | undefined {
  const node = kid(parent, name);
  if (!node) return undefined;
  const value = attr(node, 'w:val');
  return value === null || !['0', 'false', 'off'].includes(value);
}

/** A `w:val`-style child's value. */
export const childVal = (parent: Element | null | undefined, name: string): string | null =>
  attr(kid(parent, name), 'w:val');
