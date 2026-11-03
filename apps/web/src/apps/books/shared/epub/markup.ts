/**
 * Parsing the XML and XHTML inside a book. Parsed documents are inert: no
 * scripts run and nothing loads. Real books are often not well-formed, so a
 * strict parse falls back to repairs and then to the forgiving HTML parser.
 */

const VOID =
  'area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr|image|path|circle|rect|line|polyline|polygon|ellipse|use|stop';

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: '&#160;',
  mdash: '&#8212;',
  ndash: '&#8211;',
  hellip: '&#8230;',
  lsquo: '&#8216;',
  rsquo: '&#8217;',
  ldquo: '&#8220;',
  rdquo: '&#8221;',
  copy: '&#169;',
  reg: '&#174;',
  trade: '&#8482;',
  eacute: '&#233;',
  egrave: '&#232;',
  agrave: '&#224;',
  aacute: '&#225;',
  ccedil: '&#231;',
  uuml: '&#252;',
  ouml: '&#246;',
  auml: '&#228;',
  szlig: '&#223;',
  shy: '&#173;',
  bull: '&#8226;',
  middot: '&#183;',
  times: '&#215;',
  deg: '&#176;',
  laquo: '&#171;',
  raquo: '&#187;',
};

function hasParseError(doc: Document): boolean {
  return doc.getElementsByTagName('parsererror').length > 0;
}

/** Turns what HTML defines but XML doesn't, like `&nbsp;` and a stray `&`, into valid XML. */
export function repairXml(source: string): string {
  return source
    .replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, (match, name: string) => {
      if (['amp', 'lt', 'gt', 'quot', 'apos'].includes(name)) return match;
      return NAMED_ENTITIES[name] ?? '';
    })
    .replace(/&(?!(?:#\d+|#x[\da-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);)/g, '&amp;');
}

/** Rewrites `<a id="x"/>` as `<a id="x"></a>`, as the HTML parser would nest what follows. */
export function expandSelfClosing(source: string): string {
  return source.replace(/<([a-zA-Z][\w:.-]*)((?:\s[^<>]*?)?)\/>/g, (match, tag: string, rest: string) =>
    new RegExp(`^(?:${VOID})$`, 'i').test(tag) ? match : `<${tag}${rest}></${tag}>`,
  );
}

const stripProlog = (source: string) => source.replace(/^[\s\uFEFF]+/, '');

/** A data file such as the package document or NCX. */
export function parseXml(source: string): Document {
  const clean = stripProlog(source);
  const parser = new DOMParser();
  const strict = parser.parseFromString(clean, 'application/xml');
  if (!hasParseError(strict)) return strict;
  const repaired = parser.parseFromString(repairXml(clean), 'application/xml');
  if (!hasParseError(repaired)) return repaired;
  return parser.parseFromString(expandSelfClosing(clean), 'text/html');
}

const XHTML = 'http://www.w3.org/1999/xhtml';

/** A chapter, as a document whose elements are real HTML elements with a body. */
export function parseChapter(source: string): Document {
  const clean = stripProlog(source);
  const parser = new DOMParser();
  for (const attempt of [clean, repairXml(clean)]) {
    const doc = parser.parseFromString(attempt, 'application/xml');
    const root = doc.documentElement;
    if (!hasParseError(doc) && root.namespaceURI === XHTML && root.localName === 'html') {
      if (doc.querySelector('body')) return doc;
    }
  }
  return parser.parseFromString(expandSelfClosing(clean), 'text/html');
}

/** All descendants with a local name, whatever namespace prefix the book chose. */
export function byLocal(root: Document | Element, name: string): Element[] {
  const wanted = name.toLowerCase();
  return [...root.getElementsByTagName('*')].filter((el) => el.localName.toLowerCase() === wanted);
}

/** An attribute, whatever namespace prefix the book chose for it. */
export function attrLocal(element: Element, name: string): string | null {
  const direct = element.getAttribute(name);
  if (direct !== null) return direct;
  for (const attr of element.attributes) {
    if (attr.localName.toLowerCase() === name.toLowerCase()) return attr.value;
  }
  return null;
}

export const collapseSpace = (text: string | null | undefined): string =>
  (text ?? '').replace(/\s+/g, ' ').trim();
