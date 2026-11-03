import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  bookFileName,
  cleanAuthor,
  cleanTitle,
  epubBook,
  hasContentEncryption,
  isJunkTitle,
  parseFileName,
  pdfBook,
  readEpub,
  sanitiseName,
  uniqueBookName,
} from './books.mjs';

const webApp = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'web');
const { strToU8, zipSync } = createRequire(join(webApp, 'package.json'))('fflate');

test('titles lose subtitles, editions and encoded marks', () => {
  assert.equal(cleanTitle('Quiet Rivers: A History of Water'), 'Quiet Rivers');
  assert.equal(cleanTitle('Quiet Rivers - Updated Edition: More'), 'Quiet Rivers');
  assert.equal(cleanTitle('Paper Lanterns, Expanded and Updated'), 'Paper Lanterns');
  assert.equal(cleanTitle('Paper Lanterns, Updated Edition'), 'Paper Lanterns');
  assert.equal(cleanTitle('Tom &amp; Ann&#x2019;s Map'), "Tom & Ann's Map");
  assert.equal(cleanTitle('Will It Float?: A Test'), 'Will It Float?');
  assert.equal(cleanTitle('[Long Field 01] • How It Began'), 'Long Field');
  assert.equal(cleanTitle('$5 Dinners'), '$5 Dinners');
});

test('titles that are really file names or placeholders count as junk', () => {
  for (const title of [
    '',
    'PrintOMatic MX Output',
    'chapter-one.doc',
    'Ana Field - Quiet Rivers.epub',
    'Ana Field - Quiet Rivers_ A History',
    'Quiet Rivers (z-lib.org)',
    'Untitled',
    'Microsoft Word - draft',
  ]) {
    assert.equal(isJunkTitle(title), true, title);
  }
  assert.equal(isJunkTitle('Quiet Rivers'), false);
});

test('authors come out as one name in reading order', () => {
  assert.equal(cleanAuthor('Field, Ana'), 'Ana Field');
  assert.equal(cleanAuthor('Field,Ana Mae'), 'Ana Mae Field');
  assert.equal(cleanAuthor('Field, Ana, Mae'), 'Ana Mae Field');
  assert.equal(cleanAuthor('Ana Field, Ben Hart'), 'Ana Field');
  assert.equal(cleanAuthor('Ana Field; ; Ben Hart'), 'Ana Field');
  assert.equal(cleanAuthor('Ana M. Field, Ph.D.'), 'Ana M. Field');
  assert.equal(cleanAuthor('Ana Field [Field, Ana]'), 'Ana Field');
  assert.equal(cleanAuthor('ana field'), 'Ana Field');
  assert.equal(cleanAuthor('de Ana Field'), 'de Ana Field');
  assert.equal(cleanAuthor('Unknown'), undefined);
  assert.equal(cleanAuthor('books4u.com'), undefined);
  assert.equal(cleanAuthor(undefined), undefined);
});

test('file names give up their title and author, whatever shape they are in', () => {
  const quiet = { title: 'Quiet Rivers', author: 'Ana Field' };
  for (const name of [
    'Ana Field - Quiet Rivers_ A History of Water-Ink Press (2019)(Z-Lib.io).epub',
    'Quiet Rivers by Ana Field (z-lib.org).epub',
    'Quiet Rivers (Ana Field) (Z-Library).pdf',
    'Quiet Rivers -- Ana Field -- 2020 -- Ink Press -- 0123456789.epub',
    'Quiet Rivers_ A History of Water -- Field, Ana -- 2020.epub',
    'Ink Press._Field, Ana - Quiet Rivers_ A History (2019_2020) - libgen.li.epub',
    '(The Series) Ana Field - Quiet Rivers (The Series)-Ink Press (1991)(Z-Lib.io).pdf',
    '[Stand-Alone _1] Ana Field - Quiet Rivers (2012, Ink Press) - libgen.li.epub',
  ]) {
    assert.deepEqual(parseFileName(name), quiet, name);
  }
  assert.deepEqual(parseFileName('pdfcoffee.com_paper-lantern-guide-step-2pdf-3-pdf-free.pdf'), {
    title: 'Paper Lantern Guide Step 2',
    author: undefined,
  });
  assert.deepEqual(parseFileName('Salt_and_Other_Stories.epub'), {
    title: 'Salt and Other Stories',
    author: undefined,
  });
  assert.equal(parseFileName('The Long Field (1).epub').title, 'The Long Field');
});

test('an EPUB goes by its metadata unless that is junk', () => {
  const name = 'x.epub';
  assert.deepEqual(epubBook({ title: 'Salt: A Life', author: 'Field, Ana' }, name), {
    title: 'Salt',
    author: 'Ana Field',
  });
  assert.deepEqual(
    epubBook({ title: 'Ana Field - Salt_ A Life (Z-Lib.io).epub', author: 'Unknown' }, 'junk.epub'),
    { title: 'Junk', author: undefined },
  );
  assert.deepEqual(
    epubBook(
      { title: 'Ana Field - Salt_ A Life', author: 'Unknown' },
      'Ana Field - Salt_ A Life(Z-Lib.io).epub',
    ),
    { title: 'Salt', author: 'Ana Field' },
  );
});

test('a PDF with junk metadata goes by its file name, author included', () => {
  assert.deepEqual(
    pdfBook({ title: 'PrintOMatic MX Output', author: 'A Typesetter' }, 'Ana Field - Salt.pdf'),
    { title: 'Salt', author: 'Ana Field' },
  );
  assert.deepEqual(
    pdfBook({ title: 'chapter.doc', author: 'A Typesetter' }, 'Salt (Ana Field).pdf'),
    { title: 'Salt', author: 'Ana Field' },
  );
  assert.deepEqual(pdfBook({ title: 'Salt', author: 'Ben Hart' }, 'whatever.pdf'), {
    title: 'Salt',
    author: 'Ben Hart',
  });
});

test('names are safe on any file system', () => {
  assert.equal(sanitiseName('F*ck: This/That?'), 'F-ck - This-That');
  assert.equal(sanitiseName('..hidden.'), 'hidden');
  assert.equal(sanitiseName('a<b>"c|d\u0007'), 'abcd');
  assert.equal(bookFileName({ title: 'Salt', author: 'Ana Field' }, '.epub'), 'Salt - Ana Field.epub');
  assert.equal(bookFileName({ title: 'Salt' }, '.pdf'), 'Salt.pdf');
  const long = bookFileName({ title: 'é'.repeat(400), author: 'Ana Field' }, '.epub');
  assert.ok(Buffer.byteLength(long) <= 200);
  assert.ok(long.endsWith(' - Ana Field.epub'));
});

test('names that collide are numbered, whatever their case', () => {
  const taken = new Set();
  assert.equal(uniqueBookName('Salt - Ana.epub', taken), 'Salt - Ana.epub');
  assert.equal(uniqueBookName('SALT - ana.epub', taken), 'SALT - ana (2).epub');
  assert.equal(uniqueBookName('Salt - Ana.epub', taken), 'Salt - Ana (3).epub');
  assert.equal(uniqueBookName('Salt - Ana.pdf', taken), 'Salt - Ana.pdf');
});

const encrypted = (algorithm, uri) =>
  `<encryption><enc:EncryptedData><enc:EncryptionMethod Algorithm="${algorithm}"/>` +
  `<enc:CipherData><enc:CipherReference URI="${uri}"/></enc:CipherData></enc:EncryptedData></encryption>`;

test('locked content counts as DRM, obfuscated fonts do not', () => {
  const aes = 'http://www.w3.org/2001/04/xmlenc#aes128-cbc';
  const fonts = 'http://www.idpf.org/2008/embedding';
  assert.equal(hasContentEncryption(''), false);
  assert.equal(hasContentEncryption(encrypted(fonts, 'OEBPS/fonts/a.otf')), false);
  assert.equal(hasContentEncryption(encrypted(aes, 'OEBPS/one.xhtml')), true);
  assert.equal(hasContentEncryption(encrypted(fonts, 'OEBPS/one.xhtml')), true);
});

const epub = (opf, files = {}) =>
  zipSync({
    'META-INF/container.xml': strToU8('<rootfile full-path="OEBPS/b.opf"/>'),
    'OEBPS/b.opf': strToU8(opf),
    ...files,
  });

test('reads an EPUB’s metadata and offers cover images, best first', () => {
  const book = readEpub(
    epub(
      `<dc:title>Salt</dc:title><dc:title>Other</dc:title><dc:creator opf:role="aut">Ana</dc:creator>
       <item id="c" href="i/c%20c.png" media-type="image/png" properties="cover-image"/>
       <item id="p" href="t/p.xhtml" media-type="text/html"/>
       <guide><reference type="cover" href="t/p.xhtml"/></guide>`,
      {
        'OEBPS/i/c c.png': new Uint8Array([1]),
        'OEBPS/t/p.xhtml': strToU8('<img src="../i/d.jpg"/>'),
        'OEBPS/i/d.jpg': new Uint8Array([2]),
      },
    ),
  );
  assert.equal(book.title, 'Salt');
  assert.equal(book.author, 'Ana');
  assert.equal(book.encrypted, false);
  assert.deepEqual(
    [...book.covers()].map((image) => image[0]),
    [1, 2],
  );
});

test('a file that is no EPUB is an error, not an empty book', () => {
  assert.throws(() => readEpub(new Uint8Array([1, 2, 3])));
  assert.throws(() => readEpub(zipSync({ a: new Uint8Array([1]) })));
});
