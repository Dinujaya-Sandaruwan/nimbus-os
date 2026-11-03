import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';

import { BookError, describeBookError } from '../errors';

import { decodeText } from './encoding';
import { buildEpub } from './fixture.test-helper';
import { parseChapter, parseXml } from './markup';
import { readEpubMetadata } from './metadata';
import { readEncryption, readPackage } from './opf';
import { isExternal, resolveHref } from './paths';
import { EpubZip, memorySource } from './zip';

const zipOf = (bytes: Uint8Array) => EpubZip.open(memorySource(bytes));

describe('resolveHref', () => {
  it('resolves relative paths, percent escapes and fragments', () => {
    expect(resolveHref('OEBPS/text/a.xhtml', '../img/my%20pic.png#x')).toEqual({
      path: 'OEBPS/img/my pic.png',
      fragment: 'x',
    });
  });

  it('treats a bare fragment as the same file', () => {
    expect(resolveHref('OEBPS/a.xhtml', '#note1')).toEqual({
      path: 'OEBPS/a.xhtml',
      fragment: 'note1',
    });
  });

  it('recognises links that leave the book', () => {
    expect(isExternal('https://example.com/x')).toBe(true);
    expect(isExternal('//example.com/x')).toBe(true);
    expect(isExternal('javascript:alert(1)')).toBe(true);
    expect(isExternal('chapter.xhtml')).toBe(false);
  });
});

describe('decodeText', () => {
  it('honours a byte order mark', () => {
    expect(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, 0x68, 0x69]))).toBe('hi');
  });

  it('reads a declared encoding', () => {
    const bytes = new Uint8Array([
      ...strToU8('<?xml version="1.0" encoding="iso-8859-1"?><p>caf'),
      0xe9,
      ...strToU8('</p>'),
    ]);
    expect(decodeText(bytes)).toContain('café');
  });

  it('falls back when bytes are not the UTF-8 they claim to be', () => {
    expect(decodeText(new Uint8Array([0x63, 0xe9, 0x20, 0x61]))).toBe('cé a');
  });
});

describe('markup', () => {
  it('survives named entities strict XML would refuse', () => {
    const doc = parseXml('<a><b>one&nbsp;two &mdash; three</b></a>');
    expect(doc.documentElement.textContent).toContain('three');
  });

  it('keeps reading a chapter whose markup is broken', () => {
    const doc = parseChapter('<html><body><p>Open<p>Still open<br></body></html>');
    expect(doc.body.textContent).toContain('Still open');
  });

  it('does not let a self-closing tag swallow what follows it', () => {
    const doc = parseChapter('<html><body><a id="x"/><div/><p>After</p></body>');
    expect(doc.querySelector('p')?.textContent).toBe('After');
    expect(doc.querySelector('a')?.textContent).toBe('');
  });
});

describe('readPackage', () => {
  it('finds the title, author, manifest and reading order', async () => {
    const info = await readPackage(await zipOf(buildEpub()));
    expect(info.title).toBe('The Paper Lantern');
    expect(info.authors).toEqual(['Ida Marsh']);
    expect(info.spine.map((ref) => ref.item.path)).toEqual([
      'OEBPS/one.xhtml',
      'OEBPS/two.xhtml',
    ]);
  });

  it('finds the package without a container file', async () => {
    const info = await readPackage(await zipOf(buildEpub({ omitContainer: true })));
    expect(info.title).toBe('The Paper Lantern');
  });

  it('reads metadata through a range source without unpacking the book', async () => {
    const meta = await readEpubMetadata(memorySource(buildEpub()));
    expect(meta).toMatchObject({ title: 'The Paper Lantern', author: 'Ida Marsh', locked: false });
  });
});

describe('damaged and protected books', () => {
  it('says a non-archive is damaged', async () => {
    await expect(zipOf(strToU8('this is not a zip file at all'))).rejects.toBeInstanceOf(BookError);
  });

  it('says a book with encrypted chapters is protected', async () => {
    const encryption = `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/><enc:CipherData><enc:CipherReference URI="OEBPS/one.xhtml"/></enc:CipherData></enc:EncryptedData></encryption>`;
    const zip = await zipOf(buildEpub({ encryption }));
    const error = await readEncryption(zip).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BookError);
    expect((error as BookError).code).toBe('drm');
    expect(describeBookError(error).title).toMatch(/DRM/);
  });

  it('recognises obfuscated fonts as readable', async () => {
    const encryption = `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/><enc:CipherData><enc:CipherReference URI="OEBPS/font.otf"/></enc:CipherData></enc:EncryptedData></encryption>`;
    const fonts = await readEncryption(await zipOf(buildEpub({ encryption })));
    expect(fonts.get('OEBPS/font.otf')).toBe('idpf');
  });
});
