import type { Node as PMNode } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../../shared/model/document';
import { addList, numberLevels } from '../../../shared/model/numbering';
import { schema } from '../../../shared/model/schema';
import type { CommentThread } from '../../../shared/model/types';
import { attr, find, findAll, kid, kids, parseXml } from '../xml';
import { text, unzip } from '../zip';

import { writeDocx } from './docx';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const { paragraph, table, table_row, table_cell } = schema.nodes;
const p = (content: string | PMNode[] = '', attrs: Record<string, unknown> = {}) =>
  paragraph.create(
    attrs,
    typeof content !== 'string' ? content : content === '' ? null : schema.text(content),
  );
const cell = (content: string, attrs: Record<string, unknown> = {}) =>
  table_cell.create(attrs, p(content));

function build(content: PMNode[], extra: Record<string, unknown> = {}): PMNode {
  const base = createDocument({ locale: 'en-US', now: new Date('2026-01-02T03:04:05Z') });
  return schema.nodes.doc.create({ ...base.attrs, ...extra }, content);
}

function open(doc: PMNode) {
  const files = unzip(writeDocx(doc));
  const xml = (path: string) => {
    const source = text(files[path]);
    if (source === null) throw new Error(`${path} is missing`);
    return parseXml(source);
  };
  return { files, xml };
}

const body = (doc: Document) => find(doc, 'w:body');

describe('writeDocx', () => {
  it('packages the parts Word needs, each typed and related', () => {
    const { files, xml } = open(build([p('Hello')]));
    for (const path of [
      '[Content_Types].xml',
      '_rels/.rels',
      'word/document.xml',
      'word/_rels/document.xml.rels',
      'word/styles.xml',
      'word/settings.xml',
      'word/theme/theme1.xml',
      'word/footnotes.xml',
      'word/endnotes.xml',
      'docProps/core.xml',
      'docProps/app.xml',
    ])
      expect(files[path], path).toBeDefined();
    const types = xml('[Content_Types].xml');
    const overrides = findAll(types, 'ct:Override').map((node) => node.getAttribute('PartName'));
    expect(overrides).toContain('/word/document.xml');
    expect(overrides).toContain('/word/styles.xml');
    const rels = findAll(xml('word/_rels/document.xml.rels'), 'rel:Relationship').map((node) =>
      node.getAttribute('Target'),
    );
    expect(rels).toEqual(
      expect.arrayContaining(['styles.xml', 'settings.xml', 'theme/theme1.xml']),
    );
    expect(find(xml('docProps/core.xml'), 'dcterms:created')?.textContent).toBe(
      '2026-01-02T03:04:05Z',
    );
  });

  it('writes paragraphs with their style and formatting, and runs with theirs', () => {
    const bold = schema.marks.bold.create();
    const doc = build([
      p('Title', { style: 'Heading1', props: { align: 'center', spaceAfter: 6 } }),
      p([schema.text('plain '), schema.text('bold', [bold])]),
    ]);
    const paragraphs = kids(body(open(doc).xml('word/document.xml')), 'w:p');
    const [heading, second] = paragraphs;
    expect(attr(find(heading, 'w:pStyle'), 'w:val')).toBe('Heading1');
    expect(attr(find(heading, 'w:jc'), 'w:val')).toBe('center');
    expect(attr(find(heading, 'w:spacing'), 'w:after')).toBe('120');
    const runs = kids(second, 'w:r');
    expect(runs.map((run) => find(run, 'w:t')?.textContent)).toEqual(['plain ', 'bold']);
    expect(find(runs[0], 'w:b')).toBeUndefined();
    expect(find(runs[1], 'w:b')).toBeDefined();
  });

  it('names underlines as Word does', () => {
    const underline = schema.marks.underline.create({ style: 'dashHeavy' });
    const doc = build([p([schema.text('dashed', [underline])])]);
    const run = find(body(open(doc).xml('word/document.xml')), 'w:r');
    expect(attr(find(run, 'w:u'), 'w:val')).toBe('dashedHeavy');
  });

  it('ends the body with the section: page size, margins and header references', () => {
    const header = [
      { type: 'paragraph', attrs: { style: 'Header' }, content: [{ type: 'text', text: 'Top' }] },
    ];
    const { files, xml } = open(build([p('x')], { headers: { default: header } }));
    const section = kid(body(xml('word/document.xml')), 'w:sectPr');
    const page = docAttrs(build([])).page;
    expect(Number(attr(find(section, 'w:pgSz'), 'w:w'))).toBe(Math.round(page.width * 20));
    expect(Number(attr(find(section, 'w:pgMar'), 'w:left'))).toBe(
      Math.round(page.margins.left * 20),
    );
    const reference = find(section, 'w:headerReference');
    expect(attr(reference, 'w:type')).toBe('default');
    expect(files['word/header1.xml']).toBeDefined();
    expect(find(xml('word/header1.xml'), 'w:t')?.textContent).toBe('Top');
    const rel = findAll(xml('word/_rels/document.xml.rels'), 'rel:Relationship').find(
      (node) => node.getAttribute('Id') === attr(reference, 'r:id'),
    );
    expect(rel?.getAttribute('Target')).toBe('header1.xml');
  });

  it('writes lists to numbering.xml and points the paragraphs at them', () => {
    const { numbering, numId } = addList(docAttrs(build([])).numbering, numberLevels());
    const doc = build([p('One', { num: { numId, level: 0 } })], { numbering });
    const { xml } = open(doc);
    const numPr = find(body(xml('word/document.xml')), 'w:numPr');
    expect(attr(find(numPr, 'w:ilvl'), 'w:val')).toBe('0');
    const wordId = attr(find(numPr, 'w:numId'), 'w:val');
    const parts = xml('word/numbering.xml');
    const num = findAll(parts, 'w:num').find((node) => attr(node, 'w:numId') === wordId);
    expect(num).toBeDefined();
    const level = find(find(parts, 'w:abstractNum'), 'w:lvl');
    expect(attr(find(level, 'w:numFmt'), 'w:val')).toBe('decimal');
    expect(attr(find(level, 'w:lvlText'), 'w:val')).toBe('%1.');
  });

  it('writes a table grid, spans across columns and merges down rows', () => {
    const grid = table.create(null, [
      table_row.create(null, [
        cell('A', { rowspan: 2, colwidth: [100] }),
        cell('B', { colspan: 2, colwidth: [50, 60] }),
      ]),
      table_row.create(null, [cell('C', { colwidth: [50] }), cell('D', { colwidth: [60] })]),
    ]);
    const tbl = find(body(open(build([grid, p()])).xml('word/document.xml')), 'w:tbl');
    const columns = findAll(tbl, 'w:gridCol').map((node) => attr(node, 'w:w'));
    expect(columns).toEqual(['1500', '750', '900']);
    const [first, second] = kids(tbl, 'w:tr');
    const firstCells = kids(first, 'w:tc');
    expect(attr(find(firstCells[0], 'w:vMerge'), 'w:val')).toBe('restart');
    expect(attr(find(firstCells[1], 'w:gridSpan'), 'w:val')).toBe('2');
    const secondCells = kids(second, 'w:tc');
    expect(secondCells).toHaveLength(3);
    expect(attr(find(secondCells[0], 'w:vMerge'), 'w:val')).toBe('continue');
    expect(secondCells.map((node) => find(node, 'w:t')?.textContent ?? '')).toEqual(['', 'C', 'D']);
  });

  it('packages pictures and relates them from the part showing them', () => {
    const image = schema.nodes.image.create({ src: PNG, width: 72, height: 36, alt: 'Dot' });
    const { files, xml } = open(build([p([image])]));
    expect(files['word/media/image1.png']?.length).toBeGreaterThan(0);
    const document = xml('word/document.xml');
    expect(find(document, 'wp:inline')).toBeDefined();
    expect(attr(find(document, 'wp:extent'), 'cx')).toBe(String(72 * 12700));
    expect(find(document, 'wp:docPr')?.getAttribute('descr')).toBe('Dot');
    const embed = attr(find(document, 'a:blip'), 'r:embed');
    const rel = findAll(xml('word/_rels/document.xml.rels'), 'rel:Relationship').find(
      (node) => node.getAttribute('Id') === embed,
    );
    expect(rel?.getAttribute('Target')).toBe('media/image1.png');
    const types = findAll(xml('[Content_Types].xml'), 'ct:Default').map((node) =>
      node.getAttribute('Extension'),
    );
    expect(types).toContain('png');
  });

  it('writes links outside as relationships and inside as anchors', () => {
    const web = schema.marks.link.create({ href: 'https://example.com' });
    const inside = schema.marks.link.create({ anchor: '_Toc1' });
    const { xml } = open(
      build([p([schema.text('web', [web]), schema.text(' '), schema.text('in', [inside])])]),
    );
    const links = findAll(xml('word/document.xml'), 'w:hyperlink');
    expect(links).toHaveLength(2);
    const id = attr(links[0], 'r:id');
    const rel = findAll(xml('word/_rels/document.xml.rels'), 'rel:Relationship').find(
      (node) => node.getAttribute('Id') === id,
    );
    expect(rel?.getAttribute('Target')).toBe('https://example.com');
    expect(rel?.getAttribute('TargetMode')).toBe('External');
    expect(attr(links[1], 'w:anchor')).toBe('_Toc1');
  });

  it('moves footnotes to their part, the reference mark starting each', () => {
    const note = schema.nodes.footnote.create({
      kind: 'foot',
      content: [
        {
          type: 'paragraph',
          attrs: { style: 'FootnoteText' },
          content: [{ type: 'text', text: 'A note' }],
        },
      ],
    });
    const { xml } = open(build([p([schema.text('Text'), note])]));
    const reference = find(xml('word/document.xml'), 'w:footnoteReference');
    expect(attr(reference, 'w:id')).toBe('1');
    const notes = findAll(xml('word/footnotes.xml'), 'w:footnote');
    expect(notes.map((node) => attr(node, 'w:id'))).toEqual(['-1', '0', '1']);
    expect(find(notes[2], 'w:footnoteRef')).toBeDefined();
    expect(notes[2]?.textContent).toContain('A note');
  });

  it('brackets commented text and writes the thread with its replies', () => {
    const thread: CommentThread = {
      id: 'c1',
      author: 'Ann',
      initials: 'A',
      date: '2026-01-01T00:00:00Z',
      text: ['Check this'],
      resolved: true,
      replies: [{ id: 'r1', author: 'Bob', initials: 'B', date: '', text: ['Done'] }],
    };
    const mark = schema.marks.comment.create({ id: 'c1' });
    const doc = build([p([schema.text('see '), schema.text('here', [mark])])], {
      comments: { c1: thread },
    });
    const { xml } = open(doc);
    const document = xml('word/document.xml');
    expect(findAll(document, 'w:commentRangeStart').map((node) => attr(node, 'w:id'))).toEqual([
      '0',
      '1',
    ]);
    expect(findAll(document, 'w:commentReference')).toHaveLength(2);
    const comments = findAll(xml('word/comments.xml'), 'w:comment');
    expect(comments.map((node) => attr(node, 'w:author'))).toEqual(['Ann', 'Bob']);
    const extended = findAll(xml('word/commentsExtended.xml'), 'w15:commentEx');
    expect(extended[1]?.getAttribute('w15:paraIdParent')).toBe(
      extended[0]?.getAttribute('w15:paraId'),
    );
    expect(extended[0]?.getAttribute('w15:done')).toBe('1');
  });

  it('marks tracked insertions and deletions', () => {
    const change = { author: 'Ann', date: '2026-01-01T00:00:00Z', id: 'x' };
    const doc = build([
      p([
        schema.text('new', [schema.marks.insertion.create(change)]),
        schema.text('old', [schema.marks.deletion.create(change)]),
      ]),
    ]);
    const document = open(doc).xml('word/document.xml');
    expect(find(find(document, 'w:ins'), 'w:t')?.textContent).toBe('new');
    expect(find(find(document, 'w:del'), 'w:delText')?.textContent).toBe('old');
  });

  it('anchors a text box in the paragraph after it', () => {
    const box = schema.nodes.text_box.create({ width: 144, height: 72 }, p('Inside'));
    const document = open(build([box, p('After')])).xml('word/document.xml');
    const paragraphs = kids(body(document), 'w:p');
    expect(paragraphs).toHaveLength(1);
    expect(find(paragraphs[0], 'wp:anchor')).toBeDefined();
    expect(find(find(paragraphs[0], 'w:txbxContent'), 'w:t')?.textContent).toBe('Inside');
  });

  it('writes a table of contents as a gallery control round the TOC field', () => {
    const toc = schema.nodes.toc.create(null, [
      p('Contents', { style: 'TOCHeading' }),
      p('Intro', { style: 'TOC1' }),
      p('Method', { style: 'TOC1' }),
    ]);
    const document = open(build([toc, p('Body')])).xml('word/document.xml');
    const sdt = find(document, 'w:sdt');
    expect(attr(find(sdt, 'w:docPartGallery'), 'w:val')).toBe('Table of Contents');
    const chars = findAll(sdt, 'w:fldChar').map((node) => attr(node, 'w:fldCharType'));
    expect(chars).toEqual(['begin', 'separate', 'end']);
    expect(find(sdt, 'w:instrText')?.textContent).toContain('TOC');
  });

  it('writes a page break as a paragraph holding it', () => {
    const document = open(build([p('a'), schema.nodes.page_break.create(), p('b')])).xml(
      'word/document.xml',
    );
    const breaks = findAll(document, 'w:br');
    expect(attr(breaks[0], 'w:type')).toBe('page');
  });

  it('writes every part as well-formed XML', () => {
    const note = schema.nodes.footnote.create({ kind: 'end', content: [] });
    const image = schema.nodes.image.create({
      src: PNG,
      width: 20,
      height: 20,
      wrap: 'square',
      border: { width: 1, color: 'accent1-25' },
    });
    const doc = build([
      p([
        schema.text('A & <b> "q"', [schema.marks.color.create({ value: 'accent2+40' })]),
        note,
        image,
      ]),
      schema.nodes.text_box.create(null, [p('Box')]),
      table.create(null, [table_row.create(null, [cell('x', { background: '#ff0000' })])]),
    ]);
    const { files } = open(doc);
    for (const [path, bytes] of Object.entries(files)) {
      if (!/\.(xml|rels)$/.test(path)) continue;
      const parsed = parseXml(text(bytes) ?? '');
      expect(parsed.getElementsByTagName('parsererror'), path).toHaveLength(0);
    }
  });

  it('writes the theme and the styles Word falls back to', () => {
    const { xml } = open(build([p()]));
    const theme = xml('word/theme/theme1.xml');
    expect(find(find(theme, 'a:accent1'), 'a:srgbClr')?.getAttribute('val')).toBe('4472C4');
    const styles = findAll(xml('word/styles.xml'), 'w:style');
    const normal = styles.find((node) => attr(node, 'w:styleId') === 'Normal');
    expect(attr(normal, 'w:default')).toBe('1');
    expect(find(xml('word/styles.xml'), 'w:docDefaults')).toBeDefined();
  });
});
