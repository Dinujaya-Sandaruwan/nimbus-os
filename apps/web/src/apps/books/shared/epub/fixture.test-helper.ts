/** Builds small EPUB files with invented text for the tests. */
import { strToU8, zipSync } from 'fflate';

export interface FixtureOptions {
  title?: string;
  author?: string;
  chapters?: { name: string; html: string }[];
  /** Extra files, by path from the archive's root. */
  files?: Record<string, string | Uint8Array>;
  manifestExtra?: string;
  ncx?: string;
  nav?: string;
  encryption?: string;
  omitContainer?: boolean;
}

export const page = (body: string, head = '') =>
  `<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Page</title>${head}</head><body>${body}</body></html>`;

export function buildEpub(options: FixtureOptions = {}): Uint8Array {
  const {
    title = 'The Paper Lantern',
    author = 'Ida Marsh',
    chapters = [
      { name: 'one.xhtml', html: page('<h1>First</h1><p>Moss grew over the quiet stones.</p>') },
      { name: 'two.xhtml', html: page('<h1>Second</h1><p>Rain tapped on the copper roof.</p>') },
    ],
    files = {},
    manifestExtra = '',
    ncx,
    nav,
    encryption,
    omitContainer,
  } = options;
  const items = chapters
    .map((c, i) => `<item id="c${i}" href="${c.name}" media-type="application/xhtml+xml"/>`)
    .join('');
  const refs = chapters.map((_, i) => `<itemref idref="c${i}"/>`).join('');
  const navItem = nav
    ? '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'
    : '';
  const ncxItem = ncx ? '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>' : '';
  const opf = `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:12345678-1234-1234-1234-123456789abc</dc:identifier><dc:title>${title}</dc:title><dc:creator>${author}</dc:creator><dc:language>en</dc:language></metadata><manifest>${navItem}${ncxItem}${items}${manifestExtra}</manifest><spine${ncx ? ' toc="ncx"' : ''}>${refs}</spine></package>`;
  const out: Record<string, Uint8Array> = { mimetype: strToU8('application/epub+zip') };
  if (!omitContainer) {
    out['META-INF/container.xml'] = strToU8(
      '<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    );
  }
  out['OEBPS/content.opf'] = strToU8(opf);
  for (const chapter of chapters) out[`OEBPS/${chapter.name}`] = strToU8(chapter.html);
  if (nav) out['OEBPS/nav.xhtml'] = strToU8(nav);
  if (ncx) out['OEBPS/toc.ncx'] = strToU8(ncx);
  if (encryption) out['META-INF/encryption.xml'] = strToU8(encryption);
  for (const [path, value] of Object.entries(files)) {
    out[path] = typeof value === 'string' ? strToU8(value) : value;
  }
  return zipSync(out);
}
