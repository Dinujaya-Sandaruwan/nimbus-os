/**
 * Writing and reading the XML an Excel file (`.xlsx`) is made of. Written
 * parts are built as strings with `el`; read ones are parsed with the
 * browser's DOMParser and walked by local name, so files from Excel,
 * LibreOffice and Google Sheets read alike whatever prefixes they use, and
 * Strict Open XML (another namespace for the same names) reads too.
 */

export const NS = {
  main: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006',
  x14ac: 'http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac',
  xr: 'http://schemas.microsoft.com/office/spreadsheetml/2014/revision',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  rel: 'http://schemas.openxmlformats.org/package/2006/relationships',
  ct: 'http://schemas.openxmlformats.org/package/2006/content-types',
} as const;

export const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';

export const escapeXml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    // Characters XML 1.0 can't hold at all; cell text escapes them first (see encodeXString).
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
 * already; text goes through `escapeXml` (or `text`).
 */
export function el(
  name: string,
  attrs: Record<string, AttrValue> = {},
  ...children: Markup[]
): string {
  let open = `<${name}`;
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    const text = typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
    open += ` ${key}="${escapeXml(text)}"`;
  }
  const body = join(children);
  return body ? `${open}>${body}</${name}>` : `${open}/>`;
}

/** Text content, escaped. */
export const text = (value: string): string => escapeXml(value);

/** A whole part: the XML declaration, then its root. */
export const part = (root: string): string => XML_HEADER + root;

/**
 * Cell text as `.xlsx` stores it (ST_Xstring): characters XML can't hold
 * (carriage returns too, which XML parsers turn into line feeds)
 * become `_xHHHH_`, and an underscore that would read as such an escape
 * becomes `_x005F_`.
 */
export function encodeXString(value: string): string {
  return (
    value
      .replace(/_(x[0-9A-Fa-f]{4}_)/g, '_x005F_$1')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b-\u001f￾￿]/g, (ch) => {
        const code = ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0');
        return `_x${code}_`;
      })
  );
}

/** Cell text read back from ST_Xstring: `_x000D_` is a carriage return, and so on. */
export function decodeXString(value: string): string {
  if (!value.includes('_x')) return value;
  return value.replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );
}

// ---- Reading ----

/** The part's XML, or null when it isn't well-formed. */
export function parseXml(source: string): Document | null {
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  return doc.getElementsByTagName('parsererror').length ? null : doc;
}

/** The element's children named `name` (by local name); all its element children without one. */
export function kids(parent: Element | null | undefined, name?: string): Element[] {
  if (!parent) return [];
  const all = Array.from(parent.children);
  return name ? all.filter((node) => node.localName === name) : all;
}

export function kid(parent: Element | null | undefined, name: string): Element | undefined {
  if (!parent) return undefined;
  for (const node of Array.from(parent.children)) if (node.localName === name) return node;
  return undefined;
}

/** Follows a path of child names, as `kidAt(root, 'bookViews', 'workbookView')`. */
export function kidAt(parent: Element | null | undefined, ...path: string[]): Element | undefined {
  let node: Element | undefined = parent ?? undefined;
  for (const name of path) node = kid(node, name);
  return node;
}

/** Every element named `name` (by local name) anywhere under `parent`. */
export function findAll(parent: Element | Document | null | undefined, name: string): Element[] {
  if (!parent) return [];
  return Array.from(parent.getElementsByTagNameNS('*', name));
}

export function find(
  parent: Element | Document | null | undefined,
  name: string,
): Element | undefined {
  return findAll(parent, name)[0];
}

/** An unprefixed attribute, or null when it isn't there. */
export function attr(node: Element | null | undefined, name: string): string | null {
  return node ? node.getAttribute(name) : null;
}

/** A numeric attribute, or undefined when it's missing or not a number. */
export function numAttr(node: Element | null | undefined, name: string): number | undefined {
  const value = attr(node, name);
  if (value === null || value.trim() === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

/** An xsd:boolean attribute (`1`, `true`, `0`, `false`), or `fallback` when it's missing. */
export function boolAttr(
  node: Element | null | undefined,
  name: string,
  fallback: boolean,
): boolean {
  const value = attr(node, name);
  if (value === null) return fallback;
  return value === '1' || value.toLowerCase() === 'true' || value.toLowerCase() === 'on';
}

/** The relationship id an element points with (`r:id`, `r:embed`), whatever its prefix. */
export function relAttr(node: Element | null | undefined, name = 'id'): string | null {
  if (!node) return null;
  for (const attribute of Array.from(node.attributes))
    if (attribute.localName === name && attribute.namespaceURI?.includes('relationships'))
      return attribute.value;
  return null;
}

/** The element's text, `_xHHHH_` escapes decoded. */
export const textOf = (node: Element | null | undefined): string =>
  decodeXString(node?.textContent ?? '');
