import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { gunzipSync, zstdDecompressSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const webApp = join(here, '..', '..', '..', 'apps', 'web');
const webRequire = createRequire(join(webApp, 'package.json'));
const { strToU8, zipSync } = webRequire('fflate');
const sharp = webRequire('sharp');
const script = join(here, 'pack-books.mjs');

/** A real PDF with invented metadata, whose pages are blank unless `draw` gives them content. */
function pdf(pages, { title, author, draw } = {}) {
  const kids = Array.from({ length: pages }, (_, index) => `${index + 4} 0 R`).join(' ');
  const font =
    '/Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >>';
  const streams = [];
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages} /Kids [${kids}] >>`,
    `<< ${title ? `/Title (${title}) ` : ''}${author ? `/Author (${author}) ` : ''}>>`,
    ...Array.from({ length: pages }, (_, index) => {
      const content = draw?.(index);
      if (content) streams.push(content);
      const contents = content ? `${font} /Contents ${pages + 3 + streams.length} 0 R ` : '';
      return `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 450] ${contents}>>`;
    }),
  ];
  for (const stream of streams) {
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  }
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const at = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const start = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const at of offsets) body += `${String(at).padStart(10, '0')} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 3 0 R >>\n`;
  body += `startxref\n${start}\n%%EOF\n`;
  return Buffer.from(body);
}

function epub({ title, author, cover, locked }) {
  const coverItem = cover
    ? '<item id="c" href="c.png" media-type="image/png" properties="cover-image"/>'
    : '';
  return zipSync({
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8('<rootfile full-path="b.opf"/>'),
    ...(locked
      ? {
          'META-INF/encryption.xml': strToU8(
            '<EncryptedData><EncryptionMethod Algorithm="urn:aes"/><CipherReference URI="one.xhtml"/></EncryptedData>',
          ),
        }
      : {}),
    'b.opf': strToU8(`<dc:title>${title}</dc:title><dc:creator>${author}</dc:creator>${coverItem}`),
    ...(cover ? { 'c.png': cover } : {}),
  });
}

function run(...args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

function readPack(out) {
  const index = JSON.parse(gunzipSync(readFileSync(join(out, 'index.json.gz'))).toString());
  return { index, names: index.fsroot.map((node) => node[0]) };
}

const blob = (out, node) =>
  zstdDecompressSync(readFileSync(join(out, node[6].replace('../books/', ''))));

test('packs a folder of books', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'nimbus-books-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'source');
  const out = join(root, 'out');
  const reportPath = join(root, 'report.txt');
  spawnSync('mkdir', ['-p', source]);

  const cover = await sharp({
    create: { width: 800, height: 1200, channels: 3, background: '#335577' },
  })
    .png()
    .toBuffer();
  const saltBook = Buffer.from(epub({ title: 'Salt: A Life', author: 'Field, Ana', cover }));
  const files = {
    'salt (Z-Library).epub': saltBook,
    'downloadfile.epub': saltBook,
    'no-cover.epub': Buffer.from(epub({ title: 'Ember', author: 'Ben Hart' })),
    'copy-of-ember.epub': Buffer.from(epub({ title: 'Ember', author: 'Ben Hart', locked: true })),
    'Ana Field - Long Field_ A Walk-Ink Press (2019)(Z-Lib.io).pdf': pdf(12, {
      title: 'PrintOMatic MX Output',
      author: 'A Typesetter',
    }),
    'one-pager.pdf': pdf(1, { title: 'A Short Letter' }),
    'door.pdf': pdf(12, {
      title: 'Painted Door',
      author: 'Cara Moss',
      draw: (page) => (page === 1 ? '0.2 0.4 0.8 rg 20 20 260 410 re f' : null),
    }),
    'plain.pdf': pdf(12, {
      title: 'Plain Words',
      author: 'Dan Ward',
      draw: (page) =>
        page === 0
          ? `BT /F1 6 Tf 8 TL 10 430 Td ${'(plain words filling up a whole page) Tj T* '.repeat(40)}ET`
          : null,
    }),
    'broken.epub': Buffer.from('not a zip'),
    'notes.txt': Buffer.from('notes'),
    '.hidden.epub': saltBook,
  };
  for (const [name, data] of Object.entries(files)) writeFileSync(join(source, name), data);
  const before = Object.keys(files).map((name) => statSync(join(source, name)).mtimeMs);

  const result = run(`--from=${source}`, `--out=${out}`, `--report=${reportPath}`);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /Salt|Ember|Long Field/, 'titles stay in the report');

  const { index, names } = readPack(out);
  assert.deepEqual(names, [
    '.covers',
    'Ember - Ben Hart (2).epub',
    'Ember - Ben Hart.epub',
    'Long Field - Ana Field.pdf',
    'Painted Door - Cara Moss.pdf',
    'Plain Words - Dan Ward.pdf',
    'Salt - Ana Field.epub',
  ]);
  assert.match(readFileSync(join(out, 'version.txt'), 'utf8'), /^[0-9a-f]{16}\n$/);

  const salt = index.fsroot.find((node) => node[0] === 'Salt - Ana Field.epub');
  assert.equal(salt[1], saltBook.length);
  assert.equal(salt[3], 0o100644);
  assert.equal(salt[4], 1000);
  assert.match(salt[6], /^\.\.\/books\/[0-9a-f]{24}\.bin\.zst$/);
  assert.deepEqual(blob(out, salt), saltBook);

  const covers = index.fsroot.find((node) => node[0] === '.covers');
  const coverNames = covers[6].map((node) => node[0]);
  assert.ok(coverNames.includes('Salt - Ana Field.epub.webp'));
  assert.ok(!coverNames.includes('Ember - Ben Hart.epub.webp'));
  assert.ok(coverNames.includes('Painted Door - Cara Moss.pdf.webp'), 'past a blank first page');
  assert.ok(!coverNames.includes('Plain Words - Dan Ward.pdf.webp'), 'a page of text is no cover');
  assert.ok(!coverNames.includes('Long Field - Ana Field.pdf.webp'), 'nor is a blank book');
  const sidecar = covers[6].find((node) => node[0] === 'Salt - Ana Field.epub.webp');
  const shape = await sharp(blob(out, sidecar)).metadata();
  assert.equal(shape.format, 'webp');
  assert.equal(shape.height, 600);
  assert.equal(shape.width, 400);

  const report = readFileSync(reportPath, 'utf8');
  assert.match(
    report,
    /Exact copies dropped \(1\):\n.*salt \(Z-Library\)\.epub .*same bytes as downloadfile\.epub/,
  );
  assert.match(report, /Not books \(1\):\none-pager\.pdf {2}\(1 of at least 10 pages\)/);
  assert.match(report, /DRM[^\n]*\(1\):\ncopy-of-ember\.epub/);
  assert.match(report, /Unreadable \(1\):\nbroken\.epub/);
  assert.match(report, /Other kinds of file \(1\):\nnotes\.txt/);
  assert.match(report, /No cover inside[^\n]*\(4\):/);
  assert.match(report, /Salt - Ana Field\.epub {2}\(was downloadfile\.epub\)/);

  // The source folder is untouched.
  Object.keys(files).forEach((name, at) => {
    assert.equal(statSync(join(source, name)).mtimeMs, before[at]);
    assert.deepEqual(readFileSync(join(source, name)), files[name]);
  });

  // The same books make the same pack.
  const again = run(`--from=${source}`, `--out=${out}`, `--report=${reportPath}`);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, / 0 new blobs/);
  assert.deepEqual(readPack(out).index, index);
});

test('refuses places a pack must not go', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'nimbus-books-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const report = `--report=${join(root, 'report.txt')}`;

  assert.notEqual(run(report).status, 0, 'needs a source folder');
  assert.notEqual(run(`--from=${join(root, 'missing')}`, report).status, 0);

  const published = join(webApp, 'public', 'images', 'books');
  const toPublic = run(`--from=${root}`, `--out=${published}`, report);
  assert.notEqual(toPublic.status, 0);
  assert.match(toPublic.stderr, /public/);
  assert.equal(existsSync(published), false);

  const intoSource = run(`--from=${root}`, `--out=${join(root, 'out')}`, report);
  assert.notEqual(intoSource.status, 0);
  assert.equal(existsSync(join(root, 'out')), false);
});
