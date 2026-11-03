import { describe, expect, it } from 'vitest';

import { parseInline, parseRef, plainText } from './inline';

const first = (source: string) => parseInline(source)[0];

describe('parseRef', () => {
  it('splits a wikilink into its target, heading, block and alias', () => {
    expect(parseRef('Note')).toEqual({ target: 'Note', heading: null, block: null, alias: null });
    expect(parseRef('Note|shown')).toMatchObject({ target: 'Note', alias: 'shown' });
    expect(parseRef('Note#Part two')).toMatchObject({ target: 'Note', heading: 'Part two' });
    expect(parseRef('Note#^abc1|see')).toMatchObject({ block: 'abc1', alias: 'see' });
    expect(parseRef('#Here')).toMatchObject({ target: '', heading: 'Here' });
    expect(parseRef('Note#A#B')).toMatchObject({ heading: 'B' });
  });

  it('takes the escaped bar a link needs inside a table', () => {
    expect(parseRef('Note\\|shown')).toMatchObject({ target: 'Note', alias: 'shown' });
  });
});

describe('parseInline', () => {
  it('reads emphasis of every size and nesting', () => {
    expect(first('**bold**')).toEqual({
      type: 'strong',
      children: [{ type: 'text', text: 'bold' }],
    });
    expect(first('*a **b** c*')?.type).toBe('em');
    expect(plainText(parseInline('*a **b** c*'))).toBe('a b c');
    expect(first('***both***')).toMatchObject({ type: 'strong', children: [{ type: 'em' }] });
    expect(first('~~gone~~')?.type).toBe('strike');
    expect(first('==lit==')?.type).toBe('mark');
  });

  it('leaves markers that are not emphasis as they were written', () => {
    expect(plainText(parseInline('snake_case_name'))).toBe('snake_case_name');
    expect(plainText(parseInline('2 * 3 * 4'))).toBe('2 * 3 * 4');
    expect(plainText(parseInline('**never closed'))).toBe('**never closed');
    expect(plainText(parseInline('a == b'))).toBe('a == b');
    expect(plainText(parseInline('\\*not\\*'))).toBe('*not*');
  });

  it('keeps code exactly as written', () => {
    expect(first('`**x** [[y]]`')).toEqual({ type: 'code', text: '**x** [[y]]' });
    expect(first('`` a`b ``')).toEqual({ type: 'code', text: 'a`b' });
  });

  it('reads wikilinks and embeds, not inside code', () => {
    expect(first('[[Note|alias]]')).toMatchObject({
      type: 'wikilink',
      ref: { target: 'Note', alias: 'alias' },
    });
    expect(first('![[pic.png|300]]')).toMatchObject({ type: 'embed', ref: { target: 'pic.png' } });
    expect(parseInline('a [[ b')).toEqual([{ type: 'text', text: 'a [[ b' }]);
  });

  it('follows web links only, and treats local paths as notes', () => {
    expect(first('[a](https://x.dev/y)')).toMatchObject({ type: 'link', href: 'https://x.dev/y' });
    expect(first('[a](Some%20Note.md#Part)')).toMatchObject({
      type: 'notelink',
      ref: { target: 'Some Note.md', heading: 'Part' },
    });
    expect(parseInline('[a](javascript:alert(1))')).toEqual([
      { type: 'text', text: '[a](javascript:alert(1))' },
    ]);
  });

  it('finds bare addresses and leaves sentence punctuation off them', () => {
    const nodes = parseInline('see https://x.dev/a_(b). Next');
    expect(nodes[1]).toMatchObject({ type: 'link', href: 'https://x.dev/a_(b)' });
    expect(nodes[2]).toEqual({ type: 'text', text: '. Next' });
  });

  it('reads images, with an optional size', () => {
    expect(first('![cat|200x100](https://x.dev/c.png)')).toEqual({
      type: 'image',
      src: 'https://x.dev/c.png',
      alt: 'cat',
      width: 200,
      height: 100,
    });
    expect(first('![cat](pics/c.png)')).toMatchObject({
      type: 'embed',
      ref: { target: 'pics/c.png' },
    });
  });

  it('finds tags where a tag can start', () => {
    expect(parseInline('#one and #two/three')).toMatchObject([
      { type: 'tag', tag: 'one' },
      { type: 'text', text: ' and ' },
      { type: 'tag', tag: 'two/three' },
    ]);
    expect(plainText(parseInline('issue #123'))).toBe('issue #123');
    expect(plainText(parseInline('a#b'))).toBe('a#b');
    expect(parseInline('#සිංහල')[0]).toEqual({ type: 'tag', tag: 'සිංහල' });
  });

  it('reads footnotes, comments, breaks and entities', () => {
    expect(parseInline('a[^1]')[1]).toEqual({ type: 'footnote', id: '1' });
    expect(parseInline('a^[note]')[1]).toMatchObject({ type: 'inlineFootnote' });
    expect(plainText(parseInline('a%%hidden%%b'))).toBe('ab');
    expect(parseInline('a\nb')[1]).toEqual({ type: 'break' });
    expect(parseInline('a<br>b')[1]).toEqual({ type: 'break' });
    expect(plainText(parseInline('a &amp; b&#33;'))).toBe('a & b!');
  });

  it('reads math but not sums of money', () => {
    expect(first('$x^2$')).toEqual({ type: 'math', text: 'x^2' });
    expect(plainText(parseInline('$5 and $6'))).toBe('$5 and $6');
  });

  it('stays quick on input built to make it backtrack', () => {
    const started = performance.now();
    parseInline('*a '.repeat(20_000));
    parseInline('[['.repeat(20_000));
    parseInline('['.repeat(20_000));
    parseInline('`'.repeat(5_001) + 'x');
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it('stays quick on raw HTML built to make it backtrack', () => {
    const started = performance.now();
    parseInline('<b>'.repeat(20_000));
    parseInline('<b '.repeat(20_000) + '>');
    parseInline('<a x="'.repeat(10_000) + '>');
    parseInline('<b></i>'.repeat(10_000));
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  describe('raw HTML', () => {
    it('reads allowed tags, with Markdown still working inside', () => {
      expect(parseInline('a <u>b **c**</u> d')).toEqual([
        { type: 'text', text: 'a ' },
        {
          type: 'htmlInline',
          tag: 'u',
          children: [
            { type: 'text', text: 'b ' },
            { type: 'strong', children: [{ type: 'text', text: 'c' }] },
          ],
        },
        { type: 'text', text: ' d' },
      ]);
    });

    it('checks styles and drops event attributes', () => {
      expect(
        parseInline('<span style="color:red;position:fixed" onclick="alert(1)">x</span>'),
      ).toEqual([
        {
          type: 'htmlInline',
          tag: 'span',
          style: { color: 'red' },
          children: [{ type: 'text', text: 'x' }],
        },
      ]);
    });

    it('leaves other things in angle brackets as the text they are', () => {
      for (const text of ['List<String> here', 'a <foo>bar</foo>', '<script>alert(1)</script> x']) {
        expect(plainText(parseInline(text))).toBe(text);
      }
    });

    it('only links to safe places', () => {
      expect(parseInline('<a href="https://example.com">x</a>')[0]).toMatchObject({
        type: 'link',
        href: 'https://example.com',
      });
      expect(parseInline('<a href="javascript:alert(1)">x</a>')[0]).toMatchObject({
        type: 'htmlInline',
        tag: 'span',
      });
    });

    it('reads images and refuses other schemes', () => {
      expect(parseInline('<img src="a.png" alt="A" width="20">')[0]).toEqual({
        type: 'image',
        src: 'a.png',
        alt: 'A',
        width: 20,
        height: null,
      });
      expect(parseInline('<img src="javascript:alert(1)">')).toEqual([]);
    });

    it('nests the same tag, swallows strays and runs an unclosed tag to the end', () => {
      expect(plainText(parseInline('<b>a <b>b</b> c</b> d'))).toBe('a b c d');
      expect(parseInline('a</b>')).toEqual([{ type: 'text', text: 'a' }]);
      expect(plainText(parseInline('<i>to the end'))).toBe('to the end');
    });
  });
});
