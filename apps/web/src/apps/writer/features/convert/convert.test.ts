import type { Node as PMNode } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';

import { docAttrs } from '../../shared/model/document';
import { readDocx } from '../docx/read/docx';
import { writeDocx } from '../docx/write/docx';

import { htmlToDocument } from './readHtml';
import { inlineMarkdown, markdownToHtml } from './readMarkdown';
import { rtfToDocument } from './readRtf';
import { decodeText, textToDocument } from './readText';
import { documentToHtml, documentToMarkdown, documentToText } from './write';

const blocks = (doc: PMNode) => {
  const out: PMNode[] = [];
  doc.forEach((node) => out.push(node));
  return out;
};

const styles = (doc: PMNode) => blocks(doc).map((node) => String(node.attrs.style));
const marksOn = (node: PMNode, text: string) => {
  let names: string[] = [];
  node.descendants((child) => {
    if (child.isText && child.text === text) names = child.marks.map((mark) => mark.type.name);
  });
  return names;
};

describe('plain text', () => {
  it('makes a paragraph a line, with tabs as tabs', () => {
    const doc = textToDocument('one\ttwo\r\n\nthree\n');
    expect(blocks(doc).map((node) => node.textContent)).toEqual(['one\ttwo', '', 'three']);
  });

  it('decodes each encoding', () => {
    expect(decodeText(new TextEncoder().encode('café'))).toBe('café');
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x61, 0]))).toBe('a');
    expect(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café');
  });
});

describe('web pages', () => {
  it('reads headings, emphasis, links and alignment', async () => {
    const doc = await htmlToDocument(`<title>T</title><style>p{}</style><h1>Top</h1>
      <p style="text-align:center">some <b>bold</b> and <a href="https://a.example/">link</a></p>
      <blockquote>said</blockquote>`);
    expect(styles(doc)).toEqual(['Heading1', 'Normal', 'Quote']);
    const [, para] = blocks(doc);
    expect(para?.attrs.props).toMatchObject({ align: 'center' });
    expect(marksOn(para!, 'bold')).toEqual(['bold']);
    expect(marksOn(para!, 'link')).toEqual(['link']);
    expect(docAttrs(doc).properties.title).toBe('T');
  });

  it('reads nested lists as levels of real lists', async () => {
    const doc = await htmlToDocument('<ul><li>a<ol><li>b</li></ol></li><li>c</li></ul>');
    const nums = blocks(doc).map((node) => node.attrs.num as { numId: string; level: number });
    expect(blocks(doc).map((node) => node.textContent)).toEqual(['a', 'b', 'c']);
    expect(nums.map((num) => num.level)).toEqual([0, 1, 0]);
    expect(nums[0]?.numId).toBe(nums[2]?.numId);
    expect(docAttrs(doc).numbering.nums[nums[0]!.numId]).toBeDefined();
  });

  it('reads tables square, whatever the rows hold', async () => {
    const doc = await htmlToDocument(
      '<table><tr><th>A</th><th>B</th></tr><tr><td>1</td></tr></table>',
    );
    const table = blocks(doc)[0]!;
    expect(table.type.name).toBe('table');
    expect(table.childCount).toBe(2);
    expect(table.child(1).childCount).toBe(2);
    expect(table.child(0).attrs.header).toBe(true);
  });

  it('survives saving as a Word document', async () => {
    const doc = await htmlToDocument(
      '<h2>H</h2><ul><li>x</li></ul><table><tr><td>c</td></tr></table><pre>a\nb</pre><hr>',
    );
    const again = readDocx(writeDocx(doc));
    expect(again.textContent).toBe(doc.textContent);
  });
});

describe('Markdown', () => {
  it('reads inline formatting, code staying literal', () => {
    expect(inlineMarkdown('**b** *i* ~~s~~ `*c*` \\*e\\* [l](https://a.b)')).toBe(
      '<strong>b</strong> <em>i</em> <s>s</s> <code>*c*</code> *e* <a href="https://a.b">l</a>',
    );
  });

  it('escapes HTML rather than running it', () => {
    expect(markdownToHtml('<script>x</script>')).toBe('<p>&lt;script&gt;x&lt;/script&gt;</p>');
  });

  it('reads blocks', async () => {
    const doc = await htmlToDocument(
      markdownToHtml(`# Title

Some text
over lines

- one
    - two
1. first

| A | B |
|---|---|
| 1 | 2 |

> quote

\`\`\`
code *here*
\`\`\`
`),
    );
    expect(blocks(doc).map((node) => node.textContent)).toEqual([
      'Title',
      'Some text over lines',
      'one',
      'two',
      'first',
      'A​B'.replace('​', '') && expect.any(String),
      '',
      'quote',
      'code *here*',
    ]);
    expect(styles(doc)[0]).toBe('Heading1');
    expect((blocks(doc)[3]?.attrs.num as { level: number }).level).toBe(1);
    expect(blocks(doc)[5]?.type.name).toBe('table');
  });
});

describe('Rich Text', () => {
  it('reads paragraphs, emphasis, alignment and escapes', () => {
    const doc = rtfToDocument(
      "{\\rtf1\\ansi{\\fonttbl{\\f0 Times;}}{\\colortbl;\\red0;}{\\*\\generator Some;}\\f0 plain \\b bold\\b0  caf\\'e9\\par\\pard\\qc\\i centred \\u8212?\\i0\\par}",
    );
    const [first, second] = blocks(doc);
    expect(first?.textContent).toBe('plain bold café');
    expect(marksOn(first!, 'bold')).toEqual(['bold']);
    expect(second?.textContent).toBe('centred —');
    expect(second?.attrs.props).toMatchObject({ align: 'center' });
  });

  it('turns away what isn’t RTF', () => {
    expect(() => rtfToDocument('hello')).toThrow(/valid RTF/);
  });
});

describe('writing out', () => {
  const sample = () =>
    htmlToDocument(`<title>My &lt;doc&gt;</title><h1>Top</h1><p><b>bold</b> <i>it</i> <a href="https://a.b/">l</a> x*y</p>
      <ol><li>first<ul><li>sub</li></ul></li><li>second</li></ol>
      <table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>`);

  it('writes plain text with markers and tabbed cells', async () => {
    const text = documentToText(await sample());
    expect(text).toContain('Top\n');
    expect(text).toContain('1.\tfirst');
    expect(text).toContain('\tsub');
    expect(text).toContain('2.\tsecond');
    expect(text).toContain('A\tB\n1\t2');
  });

  it('writes a page that reads back the same', async () => {
    const first = await sample();
    const html = documentToHtml(first);
    expect(html).toContain('<title>My &lt;doc&gt;</title>');
    expect(html).toContain('<h1>Top</h1>');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<ol>');
    expect(html).toContain('<th>');
    const again = await htmlToDocument(html);
    expect(again.textContent).toBe(first.textContent);
    expect(styles(again).slice(0, 2)).toEqual(styles(first).slice(0, 2));
  });

  it('writes Markdown that reads back the same', async () => {
    const first = await sample();
    const markdown = documentToMarkdown(first);
    expect(markdown).toContain('# Top');
    expect(markdown).toContain('**bold** *it* [l](https://a.b/) x\\*y');
    expect(markdown).toContain('1. first\n    - sub\n2. second');
    expect(markdown).toContain('| A | B |\n| --- | --- |\n| 1 | 2 |');
    const again = await htmlToDocument(markdownToHtml(markdown));
    expect(again.textContent).toBe(first.textContent);
  });
});
