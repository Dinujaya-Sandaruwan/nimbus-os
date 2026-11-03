import { strToU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EpubBook } from './book';
import { buildEpub, page } from './fixture.test-helper';
import { readerChoices, rewriteCss } from './css';
import { frameDocument, sanitizeChapter } from './sanitize';
import { parseNav, parseNcx } from './toc';

const lookup = (path: string) => ['OEBPS/one.xhtml', 'OEBPS/two.xhtml'].indexOf(path);

describe('table of contents', () => {
  it('reads nested nav lists and skips other navs', () => {
    const nav = `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
      <nav epub:type="landmarks"><ol><li><a href="two.xhtml">Ignored</a></li></ol></nav>
      <nav epub:type="toc"><ol>
        <li><a href="one.xhtml">Part One</a><ol><li><a href="two.xhtml#s2">Deep</a></li></ol></li>
        <li><span>Heading</span><ol><li><a href="two.xhtml">Child</a></li></ol></li>
        <li><a href="missing.xhtml">Gone</a></li>
      </ol></nav></body></html>`;
    const toc = parseNav(nav, 'OEBPS/nav.xhtml', lookup);
    expect(toc.map((t) => t.label)).toEqual(['Part One', 'Heading']);
    expect(toc[0]?.children[0]).toMatchObject({ label: 'Deep', spine: 1, fragment: 's2', depth: 1 });
    expect(toc[1]?.spine).toBe(1);
  });

  it('reads NCX nav points, percent-encoded or not', () => {
    const ncx = `<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>
      <navPoint><navLabel><text>One</text></navLabel><content src="one.xhtml"/>
        <navPoint><navLabel><text>Inner</text></navLabel><content src="tw%6F.xhtml#a"/></navPoint>
      </navPoint></navMap></ncx>`;
    const toc = parseNcx(ncx, 'OEBPS/toc.ncx', lookup);
    expect(toc[0]?.label).toBe('One');
    expect(toc[0]?.children[0]).toMatchObject({ label: 'Inner', spine: 1, fragment: 'a' });
  });
});

describe('readerChoices', () => {
  it('leaves justification to the reader', () => {
    expect(readerChoices('p.x{color:red;text-align: justify !important;margin:0}')).toBe('p.x{color:red;margin:0}');
    expect(readerChoices('p{text-align:center}')).toBe('p{text-align:center}');
  });

  it('replaces a bare serif and nothing that only looks like one', () => {
    expect(readerChoices('p{font-family:serif}')).toContain('var(--nb-serif');
    expect(readerChoices('p{font-family:"Minion",serif}')).toContain('"Minion",var(--nb-serif');
    expect(readerChoices('p{font-family:sans-serif}')).toBe('p{font-family:sans-serif}');
    expect(readerChoices('p{font-family:"Lucida Serif"}')).toBe('p{font-family:"Lucida Serif"}');
  });
});

describe('rewriteCss', () => {
  const assets = {
    asset: (path: string) => Promise.resolve(path.endsWith('a.png') ? 'blob:a' : null),
    text: (path: string) => Promise.resolve(path.endsWith('b.css') ? 'b{color:red}' : null),
  };

  it('points urls at the book and removes remote ones', async () => {
    const css = await rewriteCss(
      'x{background:url("a.png")} y{background:url(https://evil.test/t.png)} z{background:url(gone.png)}',
      'OEBPS/s.css',
      assets,
    );
    expect(css).toContain('url("blob:a")');
    expect(css).not.toContain('evil.test');
    expect(css).toContain('background:none');
  });

  it('inlines imports from the book and drops remote ones', async () => {
    const css = await rewriteCss(
      '@import "b.css"; @import url(https://evil.test/x.css); p{}',
      'OEBPS/s.css',
      assets,
    );
    expect(css).toContain('b{color:red}');
    expect(css).not.toContain('evil.test');
  });
});

describe('sanitizeChapter', () => {
  const ctx = {
    path: 'OEBPS/one.xhtml',
    spineOf: lookup,
    asset: (path: string) => Promise.resolve(path.endsWith('pic.png') ? 'blob:pic' : null),
    text: () => Promise.resolve(null),
  };

  it('removes scripts, handlers, forms and remote resources', async () => {
    const result = await sanitizeChapter(
      page(`<script>bad()</script><p onclick="bad()">text</p>
        <img src="pic.png" srcset="x.png 2x" onerror="bad()"/>
        <img src="https://evil.test/track.png"/>
        <iframe src="https://evil.test"></iframe>
        <form action="https://evil.test"><input name="a"/><span>kept</span></form>
        <svg xmlns="http://www.w3.org/2000/svg"><set attributeName="onclick"/></svg>`),
      ctx,
    );
    expect(result.body).not.toMatch(/script|onclick|onerror|srcset|iframe|evil\.test|<form|<input|<set/);
    expect(result.body).toContain('blob:pic');
    expect(result.body).toContain('kept');
  });

  it('turns links into data so a frame can never navigate', async () => {
    const result = await sanitizeChapter(
      page(`<a href="two.xhtml#s">in</a><a href="https://example.com/">out</a>
        <a href="javascript:bad()">js</a><a href="#here" target="_blank">same</a>`),
      ctx,
    );
    const doc = new DOMParser().parseFromString(result.body, 'text/html');
    const links = [...doc.querySelectorAll('a')];
    expect(links.every((a) => !a.hasAttribute('href') && !a.hasAttribute('target'))).toBe(true);
    expect(links[0]?.dataset).toMatchObject({ nbSpine: '1', nbFrag: 's' });
    expect(links[1]?.dataset.nbUrl).toBe('https://example.com/');
    expect(links[2]?.dataset.nbUrl).toBeUndefined();
    expect(links[3]?.dataset).toMatchObject({ nbSpine: '0', nbFrag: 'here' });
  });

  it('collects inline styles and writes a page under a strict policy', async () => {
    const result = await sanitizeChapter(
      page('<p>x</p>', '<style>p{color:red}</style>'),
      ctx,
    );
    const html = frameDocument(result, 'p{margin:0}');
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain("default-src 'none'");
    expect(html.indexOf('color:red')).toBeLessThan(html.indexOf('margin:0'));
  });

  it('treats a chapter title linked back to the contents as a title', async () => {
    const opening = await sanitizeChapter(
      page(`<p><a href="two.xhtml"><span>4</span> The Title</a></p>${'<p>Prose with a note.<sup><a href="two.xhtml">1</a></sup></p>'.repeat(6)}`),
      ctx,
    );
    expect(opening.body.match(/data-nb-title/g)).toHaveLength(1);
    expect(opening.body).toMatch(/<a [^>]*data-nb-title[^>]*><span>4/);
  });

  it('leaves a list of links and a late link looking like links', async () => {
    const rows = '<p><a href="two.xhtml">Row</a></p>'.repeat(5);
    expect((await sanitizeChapter(page(rows), ctx)).body).not.toContain('data-nb-title');
    const late = `<p>${'word '.repeat(60)}</p><p><a href="two.xhtml">See also</a></p>`;
    expect((await sanitizeChapter(page(late), ctx)).body).not.toContain('data-nb-title');
  });
});

describe('EpubBook', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens a book and serves its chapters', async () => {
    const book = await EpubBook.open(buildEpub());
    expect(book.title).toBe('The Paper Lantern');
    expect(book.spine).toHaveLength(2);
    expect((await book.chapter(1)).body).toContain('copper roof');
    book.dispose();
  });

  it('builds contents from headings when the book has none', async () => {
    const book = await EpubBook.open(buildEpub());
    expect(book.toc.map((t) => t.label)).toEqual(['First', 'Second']);
    book.dispose();
  });

  it('maps positions in the whole book to chapters and back', async () => {
    const book = await EpubBook.open(buildEpub());
    const at = book.positionAt(book.progressAt(1, 0.5));
    expect(at.spine).toBe(1);
    expect(at.fraction).toBeCloseTo(0.5);
    book.dispose();
  });

  it('wraps a bare image spine item in a page', async () => {
    const book = await EpubBook.open(
      buildEpub({
        chapters: [{ name: 'one.xhtml', html: page('<p>x</p>') }],
        manifestExtra: '<item id="pic" href="pic.png" media-type="image/png"/>',
        files: { 'OEBPS/pic.png': strToU8('png') },
      }),
    );
    expect(book.spine).toHaveLength(1);
    book.dispose();
  });
});
