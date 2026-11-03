/**
 * Reading the attributes of raw HTML in a note. Only named, checked values get
 * out of here, so nothing a note writes can reach the page as code or layout.
 */

const ATTRIBUTE = /([a-zA-Z][a-zA-Z0-9-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

export function parseAttributes(source: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of source.matchAll(ATTRIBUTE)) {
    const name = (match[1] ?? '').toLowerCase();
    if (!found.has(name)) found.set(name, match[2] ?? match[3] ?? match[4] ?? '');
  }
  return found;
}

const COLOUR = /^(#[0-9a-f]{3,8}|[a-z]{3,24}|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/deg]+\))$/i;

/** The few properties that change how text reads, and what each may be set to. */
const ALLOWED_STYLES: Record<string, { name: string; value: RegExp }> = {
  color: { name: 'color', value: COLOUR },
  'background-color': { name: 'backgroundColor', value: COLOUR },
  background: { name: 'backgroundColor', value: COLOUR },
  'text-align': { name: 'textAlign', value: /^(left|right|center|justify|start|end)$/i },
  'font-size': {
    name: 'fontSize',
    value: /^(\d+(\.\d+)?(px|em|rem|%|pt)|x{0,2}-?small|medium|x{0,2}-?large|smaller|larger)$/i,
  },
  'font-weight': { name: 'fontWeight', value: /^(normal|bold|bolder|lighter|[1-9]00)$/i },
  'font-style': { name: 'fontStyle', value: /^(normal|italic|oblique)$/i },
  'text-decoration': {
    name: 'textDecoration',
    value: /^(none|((underline|line-through|overline)\s*)+)$/i,
  },
};

export type SafeStyle = Record<string, string>;

/** Keeps what's on the list above; position, url(), expression() and the rest are dropped. */
export function safeStyle(source: string | undefined): SafeStyle | undefined {
  if (!source) return undefined;
  const style: SafeStyle = {};
  for (const part of source.split(';')) {
    const colon = part.indexOf(':');
    if (colon === -1) continue;
    const allowed = ALLOWED_STYLES[part.slice(0, colon).trim().toLowerCase()];
    const value = part
      .slice(colon + 1)
      .replace(/!important\s*$/i, '')
      .trim();
    if (allowed?.value.test(value)) style[allowed.name] = value;
  }
  return Object.keys(style).length ? style : undefined;
}

/** A number of pixels, as width="200" or width="200px"; percentages aren't kept. */
export function pixels(value: string | undefined): number | null {
  const match = /^(\d{1,5})(px)?$/i.exec(value?.trim() ?? '');
  return match ? Number(match[1]) : null;
}
