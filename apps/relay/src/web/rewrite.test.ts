import { describe, expect, it } from 'vitest';

import { errorPage, injectIntoHtml, pageScript } from './rewrite.js';

const page = new URL('https://example.org/docs/intro.html?x=1');
const inject = (html: string) => injectIntoHtml(Buffer.from(html, 'utf8'), page).toString('utf8');

describe('injectIntoHtml', () => {
  it('inserts right after <head>', () => {
    const out = inject(
      '<!doctype html><html lang="en"><head data-x="1"><title>T</title></head></html>',
    );
    expect(out).toMatch(
      /^<!doctype html><html lang="en"><head data-x="1"><base href="https:\/\/example\.org\/docs\/intro\.html\?x=1"><meta name="referrer" content="no-referrer"><script>/,
    );
    expect(out).toContain('</script><title>T</title>');
  });

  it('falls back to <html>, the doctype or the very start', () => {
    expect(inject('<html><body>x</body></html>')).toMatch(/^<html><base /);
    expect(inject('<!DOCTYPE html><p>x')).toMatch(/^<!DOCTYPE html><base /);
    expect(inject('<p>plain</p>')).toMatch(/^<base /);
  });

  it('does not mistake <header> for <head>', () => {
    expect(inject('<html><body><header>h</header></body></html>')).toMatch(/^<html><base /);
  });

  it("keeps the page's own base", () => {
    expect(inject('<head><base href="/static/?a=1&amp;b=2"></head>')).toContain(
      '<base href="https://example.org/static/?a=1&amp;b=2">',
    );
    expect(inject("<head><base target=_top href='../up/'></head>")).toContain(
      '<base href="https://example.org/up/">',
    );
  });

  it('leaves the rest of the document byte for byte', () => {
    const bytes = Buffer.from([0x3c, 0x68, 0x65, 0x61, 0x64, 0x3e, 0xe9, 0xff, 0x00]);
    const out = injectIntoHtml(bytes, page);
    expect([...out.subarray(out.length - 3)]).toEqual([0xe9, 0xff, 0x00]);
  });
});

describe('pageScript', () => {
  it('embeds the address safely', () => {
    const script = pageScript('https://example.org/</script><script>alert(1)</script>');
    expect(script).not.toContain('</script>');
    expect(script).toContain('\\u003c/script>');
  });
});

describe('errorPage', () => {
  it('escapes the message and reports the error', () => {
    const html = errorPage('https://a.test/', 'Can’t open <page>', 'bad & worse');
    expect(html).toContain('Can’t open &lt;page>');
    expect(html).toContain('bad &amp; worse');
    expect(html).toContain("type: 'error'");
  });
});
