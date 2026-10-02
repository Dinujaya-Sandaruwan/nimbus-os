import type { Mark, Node as PMNode } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../../shared/model/document';
import { addList, numberLevels } from '../../../shared/model/numbering';
import { schema } from '../../../shared/model/schema';
import type { CommentThread } from '../../../shared/model/types';
import { writeDocx } from '../write/docx';
import { zip } from '../zip';

import { DocxError, readDocx } from './docx';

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

const roundTrip = (doc: PMNode) => readDocx(writeDocx(doc));

const children = (node: PMNode) => {
  const out: PMNode[] = [];
  node.forEach((child) => out.push(child));
  return out;
};

const markNames = (marks: readonly Mark[]) => marks.map((mark) => mark.type.name);

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

/** A package holding just a body, as the smallest Word file is. */
function wordFile(body: string, parts: Record<string, string> = {}): Uint8Array {
  return zip({
    '_rels/.rels':
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': `<?xml version="1.0"?><w:document ${W} ${R}><w:body>${body}</w:body></w:document>`,
    ...parts,
  });
}

describe('readDocx', () => {
  it('reads back paragraphs with their style and formatting, and runs with theirs', () => {
    const bold = schema.marks.bold.create();
    const red = schema.marks.color.create({ value: '#c00000' });
    const doc = roundTrip(
      build([
        p('Title', { style: 'Heading1', props: { align: 'center', spaceAfter: 6 } }),
        p([schema.text('plain '), schema.text('bold', [bold, red])]),
      ]),
    );
    const [heading, second] = children(doc);
    expect(heading?.attrs.style).toBe('Heading1');
    expect(heading?.attrs.props).toMatchObject({ align: 'center', spaceAfter: 6 });
    expect(heading?.textContent).toBe('Title');
    const runs = second ? children(second) : [];
    expect(runs.map((node) => node.text)).toEqual(['plain ', 'bold']);
    expect(markNames(runs[0]?.marks ?? [])).toEqual([]);
    expect(runs[1]?.marks.find((mark) => mark.type.name === 'bold')?.attrs.value).toBe(true);
    expect(runs[1]?.marks.find((mark) => mark.type.name === 'color')?.attrs.value).toBe('#c00000');
  });

  it('keeps underline styles Word names differently', () => {
    const underline = schema.marks.underline.create({ style: 'dashHeavy' });
    const doc = roundTrip(build([p([schema.text('dashed', [underline])])]));
    const mark = doc.firstChild?.firstChild?.marks.find((m) => m.type.name === 'underline');
    expect(mark?.attrs.style).toBe('dashHeavy');
  });

  it('reads the page, settings, properties and theme', () => {
    const original = build([p('x')]);
    const attrs = docAttrs(roundTrip(original));
    const before = docAttrs(original);
    expect(attrs.page).toEqual(before.page);
    expect(attrs.settings).toEqual(before.settings);
    expect(attrs.properties).toMatchObject({ created: '2026-01-02T03:04:05Z', revision: 1 });
    expect(attrs.theme).toEqual(before.theme);
    expect(attrs.styles.defaults).toEqual(before.styles.defaults);
  });

  it('reads lists back, each paragraph on its level', () => {
    const { numbering, numId } = addList(docAttrs(build([])).numbering, numberLevels());
    const doc = roundTrip(
      build([p('One', { num: { numId, level: 0 } }), p('Two', { num: { numId, level: 1 } })], {
        numbering,
      }),
    );
    const [one, two] = children(doc);
    const ref = one?.attrs.num as { numId: string; level: number };
    expect(ref.level).toBe(0);
    expect((two?.attrs.num as { level: number }).level).toBe(1);
    const lists = docAttrs(doc).numbering;
    const abstract = lists.abstracts[lists.nums[ref.numId]?.abstractId ?? ''];
    expect(abstract?.levels[0]).toMatchObject({ format: 'decimal', text: '%1.', start: 1 });
    expect(abstract?.levels).toHaveLength(9);
  });

  it('reads a table grid back into spans and merges', () => {
    const grid = table.create(null, [
      table_row.create(null, [
        cell('A', { rowspan: 2, colwidth: [100] }),
        cell('B', { colspan: 2, colwidth: [50, 60] }),
      ]),
      table_row.create(null, [cell('C', { colwidth: [50] }), cell('D', { colwidth: [60] })]),
    ]);
    const read = roundTrip(build([grid, p()])).firstChild;
    expect(read?.type.name).toBe('table');
    const [first, second] = read ? children(read) : [];
    const firstCells = first ? children(first) : [];
    expect(firstCells.map((node) => node.attrs.rowspan as number)).toEqual([2, 1]);
    expect(firstCells.map((node) => node.attrs.colspan as number)).toEqual([1, 2]);
    expect(firstCells[1]?.attrs.colwidth).toEqual([50, 60]);
    expect((second ? children(second) : []).map((node) => node.textContent)).toEqual(['C', 'D']);
  });

  it('reads pictures back as data', () => {
    const image = schema.nodes.image.create({ src: PNG, width: 72, height: 36, alt: 'Dot' });
    const read = roundTrip(build([p([image])])).firstChild?.firstChild;
    expect(read?.type.name).toBe('image');
    expect(read?.attrs).toMatchObject({ src: PNG, width: 72, height: 36, alt: 'Dot' });
  });

  it('reads links outside and inside the document', () => {
    const web = schema.marks.link.create({ href: 'https://example.com' });
    const inside = schema.marks.link.create({ anchor: '_Toc1' });
    const doc = roundTrip(
      build([p([schema.text('web', [web]), schema.text(' '), schema.text('in', [inside])])]),
    );
    const links = children(doc.firstChild ?? p())
      .map((node) => node.marks.find((mark) => mark.type.name === 'link')?.attrs)
      .filter(Boolean);
    expect(links).toMatchObject([{ href: 'https://example.com' }, { anchor: '_Toc1' }]);
  });

  it('reads footnotes back into their references', () => {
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
    const read = roundTrip(build([p([schema.text('Text'), note])])).firstChild?.lastChild;
    expect(read?.type.name).toBe('footnote');
    expect(read?.attrs.kind).toBe('foot');
    expect(read?.attrs.content).toMatchObject([
      { type: 'paragraph', attrs: { style: 'FootnoteText' }, content: [{ text: 'A note' }] },
    ]);
  });

  it('reads comment threads, their replies and whether they are resolved', () => {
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
    const doc = roundTrip(
      build([p([schema.text('see '), schema.text('here', [mark])])], { comments: { c1: thread } }),
    );
    const threads = Object.values(docAttrs(doc).comments);
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({
      author: 'Ann',
      text: ['Check this'],
      resolved: true,
      replies: [{ author: 'Bob', text: ['Done'] }],
    });
    const [plain, marked] = children(doc.firstChild ?? p());
    expect(markNames(plain?.marks ?? [])).toEqual([]);
    expect(marked?.text).toBe('here');
    expect(marked?.marks.find((m) => m.type.name === 'comment')?.attrs.id).toBe(threads[0]?.id);
  });

  it('reads tracked insertions and deletions', () => {
    const change = { author: 'Ann', date: '2026-01-01T00:00:00Z', id: 'x' };
    const doc = roundTrip(
      build([
        p([
          schema.text('new', [schema.marks.insertion.create(change)]),
          schema.text('old', [schema.marks.deletion.create(change)]),
        ]),
      ]),
    );
    const [inserted, deleted] = children(doc.firstChild ?? p());
    expect(markNames(inserted?.marks ?? [])).toContain('insertion');
    expect(deleted?.text).toBe('old');
    expect(deleted?.marks.find((m) => m.type.name === 'deletion')?.attrs.author).toBe('Ann');
  });

  it('puts a text box back before the paragraph it was anchored in', () => {
    const box = schema.nodes.text_box.create({ width: 144, height: 72 }, p('Inside'));
    const [first, second] = children(roundTrip(build([box, p('After')])));
    expect(first?.type.name).toBe('text_box');
    expect(first?.attrs).toMatchObject({ width: 144, height: 72 });
    expect(first?.textContent).toBe('Inside');
    expect(second?.textContent).toBe('After');
  });

  it('reads a table of contents back from its gallery control', () => {
    const toc = schema.nodes.toc.create(null, [
      p('Contents', { style: 'TOCHeading' }),
      p('Intro', { style: 'TOC1' }),
      p('Method', { style: 'TOC1' }),
    ]);
    const [read, after] = children(roundTrip(build([toc, p('Body')])));
    expect(read?.type.name).toBe('toc');
    expect(read?.attrs).toMatchObject({ levels: 3, links: true });
    expect(children(read ?? p()).map((node) => node.textContent)).toEqual([
      'Contents',
      'Intro',
      'Method',
    ]);
    expect(after?.textContent).toBe('Body');
  });

  it('reads a page break back between the paragraphs it parts', () => {
    const doc = roundTrip(build([p('a'), schema.nodes.page_break.create(), p('b')]));
    expect(children(doc).map((node) => node.type.name)).toEqual([
      'paragraph',
      'page_break',
      'paragraph',
    ]);
  });

  it('reads fields in headers and footers', () => {
    const page = schema.nodes.field.create({ type: 'PAGE', instr: 'PAGE', result: '1' });
    const footer = [p([schema.text('Page '), page]).toJSON()];
    const attrs = docAttrs(roundTrip(build([p('x')], { footers: { default: footer } })));
    expect(attrs.footers.default).toMatchObject([
      {
        type: 'paragraph',
        content: [{ text: 'Page ' }, { type: 'field', attrs: { type: 'PAGE', result: '1' } }],
      },
    ]);
  });

  it('reads Word’s complex fields, breaks and section ends', () => {
    const doc = readDocx(
      wordFile(
        '<w:p><w:bookmarkStart w:id="0" w:name="_GoBack"/><w:r><w:t>Page </w:t></w:r>' +
          '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r>' +
          '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>3</w:t></w:r>' +
          '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>' +
          '<w:p><w:pPr><w:sectPr/></w:pPr><w:r><w:t>End of one</w:t><w:br w:type="page"/><w:t>next</w:t></w:r></w:p>' +
          '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="7"/></w:numPr></w:pPr><w:r><w:t>No list</w:t></w:r></w:p>' +
          '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>',
      ),
    );
    const blocks = children(doc);
    expect(blocks.map((node) => node.type.name)).toEqual([
      'paragraph',
      'paragraph',
      'page_break',
      'paragraph',
      'page_break',
      'paragraph',
    ]);
    const field = blocks[0]?.lastChild;
    expect(field?.attrs).toMatchObject({ type: 'PAGE', instr: 'PAGE', result: '3' });
    expect(blocks[0]?.childCount).toBe(2);
    expect(blocks[5]?.attrs.num).toBeNull();
    expect(docAttrs(doc).page).toMatchObject({ width: 595.3, height: 841.9 });
  });

  it('refuses what isn’t a Word file', () => {
    expect(() => readDocx(new Uint8Array([1, 2, 3]))).toThrow(DocxError);
    expect(() => readDocx(zip({ 'readme.txt': 'hi' }))).toThrow(DocxError);
  });
});
