/** Small helpers for writing and reading the XML inside a .pptx. */

export const NS = {
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  c: 'http://schemas.openxmlformats.org/drawingml/2006/chart',
  mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006',
  p14: 'http://schemas.microsoft.com/office/powerpoint/2010/main',
  rels: 'http://schemas.openxmlformats.org/package/2006/relationships',
  types: 'http://schemas.openxmlformats.org/package/2006/content-types',
} as const;

export const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
export const ROOT_NS = `xmlns:a="${NS.a}" xmlns:r="${NS.r}" xmlns:p="${NS.p}"`;

const EMU = 12700;
export const emu = (points: number): number => Math.round(points * EMU);
export const points = (value: number): number => value / EMU;

// XML 1.0 has no way to write most control characters.
// eslint-disable-next-line no-control-regex
const ILLEGAL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g;

export function esc(text: string): string {
  return text
    .replace(ILLEGAL, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** ` name="value"` for each value that's set, in the order given. */
export function attrs(values: Record<string, string | number | boolean | undefined>): string {
  let out = '';
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) continue;
    const text = typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
    out += ` ${name}="${esc(text)}"`;
  }
  return out;
}

// Reading. Everything goes by local name, as files disagree on prefixes.

export function parseXml(text: string): Element {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const failed = doc.getElementsByTagName('parsererror')[0];
  if (failed) throw new Error('A part of the file is not valid XML.');
  return doc.documentElement;
}

export const kids = (parent: Element | null | undefined, name?: string): Element[] =>
  parent
    ? Array.from(parent.children).filter((child) => name === undefined || child.localName === name)
    : [];

export const kid = (parent: Element | null | undefined, name: string): Element | null =>
  kids(parent, name)[0] ?? null;

/** Follows a path of child names. */
export function path(parent: Element | null | undefined, ...names: string[]): Element | null {
  let at = parent ?? null;
  for (const name of names) at = kid(at, name);
  return at;
}

/** Every descendant called `name`. */
export function deep(parent: Element | null | undefined, name: string): Element[] {
  return parent ? Array.from(parent.getElementsByTagNameNS('*', name)) : [];
}

export const attr = (el: Element | null | undefined, name: string): string | undefined =>
  el?.getAttribute(name) ?? undefined;

export function numAttr(el: Element | null | undefined, name: string): number | undefined {
  const raw = attr(el, name);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

/** ST_Boolean: `1` or `true`; undefined when it isn't there. */
export function boolAttr(el: Element | null | undefined, name: string): boolean | undefined {
  const raw = attr(el, name);
  if (raw === undefined) return undefined;
  return raw === '1' || raw === 'true' || raw === 'on';
}

/** An attribute in the relationships namespace, as `r:embed`. */
export const relAttr = (el: Element | null | undefined, name: string): string | undefined =>
  el?.getAttributeNS(NS.r, name) ?? el?.getAttribute(`r:${name}`) ?? undefined;
