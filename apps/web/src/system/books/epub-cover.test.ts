import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { epubCover } from './epub-cover';

const IMAGE = new Uint8Array([1, 2, 3, 4]);

/** A small invented EPUB: the given OPF at OEBPS/book.opf, plus other files. */
function epub(opf: string, files: Record<string, Uint8Array> = {}): Uint8Array {
  return zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8(
      `<container><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>`,
    ),
    'OEBPS/book.opf': strToU8(`<package>${opf}</package>`),
    ...files,
  });
}

describe('epubCover', () => {
  it('finds the image marked cover-image', () => {
    const file = epub(
      `<manifest>
         <item id="a" href="images/other.png" media-type="image/png"/>
         <item id="c" href="images/front%20cover.jpg" media-type="image/jpeg" properties="cover-image"/>
       </manifest>`,
      { 'OEBPS/images/front cover.jpg': IMAGE, 'OEBPS/images/other.png': new Uint8Array(9) },
    );
    expect(epubCover(file)).toEqual({ data: IMAGE, type: 'image/jpeg' });
  });

  it('follows the older cover meta tag', () => {
    const file = epub(
      `<metadata><meta content="pic" name="cover"/></metadata>
       <manifest><opf:item id="pic" href="../art.png" media-type="image/png"/></manifest>`,
      { 'art.png': IMAGE },
    );
    expect(epubCover(file)).toEqual({ data: IMAGE, type: 'image/png' });
  });

  it('looks inside a cover page', () => {
    const file = epub(
      `<manifest><item id="p" href="text/front.xhtml" media-type="application/xhtml+xml"/></manifest>
       <guide><reference type="cover" href="text/front.xhtml#top"/></guide>`,
      {
        'OEBPS/text/front.xhtml': strToU8(`<svg><image xlink:href="../i/f.webp"/></svg>`),
        'OEBPS/i/f.webp': IMAGE,
      },
    );
    expect(epubCover(file)).toEqual({ data: IMAGE, type: 'image/webp' });
  });

  it('goes by the name, then the first page, when nothing is marked', () => {
    const named = epub(
      `<manifest><item id="x" href="cover.gif" media-type="image/gif"/></manifest>`,
      { 'OEBPS/cover.gif': IMAGE },
    );
    expect(epubCover(named)?.type).toBe('image/gif');
    const first = epub(
      `<manifest><item id="one" href="one.html" media-type="text/html"/></manifest>
       <spine><itemref idref="one"/></spine>`,
      { 'OEBPS/one.html': strToU8(`<p><img src="pic.png"/></p>`), 'OEBPS/pic.png': IMAGE },
    );
    expect(epubCover(first)?.type).toBe('image/png');
  });

  it('skips a marked cover that is missing and tries the next', () => {
    const file = epub(
      `<manifest>
         <item id="gone" href="gone.jpg" media-type="image/jpeg" properties="cover-image"/>
         <item id="cover-art" href="art.png" media-type="image/png"/>
       </manifest>`,
      { 'OEBPS/art.png': IMAGE },
    );
    expect(epubCover(file)?.type).toBe('image/png');
  });

  it('answers null for a book with no cover or a broken file', () => {
    expect(epubCover(epub('<manifest/>'))).toBeNull();
    expect(epubCover(new Uint8Array([9, 9, 9]))).toBeNull();
  });
});
