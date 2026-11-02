import type { Node as PMNode } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../../shared/model/document';
import { addList, numberLevels } from '../../../shared/model/numbering';
import { schema } from '../../../shared/model/schema';
import { readDocx } from '../read/docx';
import { attr, findAll, kids, parseXml } from '../xml';
import { text, unzip } from '../zip';

import { writeDocx } from './docx';

/**
 * What Word holds a package to: it refuses a file with children out of
 * schema order, a relationship with no target, or a cell with no paragraph
 * at its end, however well-formed the XML. No Word here, so this checks
 * those rules on a document using a bit of everything.
 */

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** ECMA-376's sequences for the properties Word is strict about. */
const ORDER: Record<string, string[]> = {
  'w:rPr':
    'rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath'.split(
      ' ',
    ),
  'w:pPr':
    'pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange'.split(
      ' ',
    ),
  'w:tblPr':
    'tblStyle tblpPr tblOverlap bidiVisual tblStyleRowBandSize tblStyleColBandSize tblW jc tblCellSpacing tblInd tblBorders shd tblLayout tblCellMar tblLook tblCaption tblDescription'.split(
      ' ',
    ),
  'w:trPr': [],
  'w:tcPr':
    'cnfStyle tcW gridSpan hMerge vMerge tcBorders shd noWrap tcMar textDirection tcFitText vAlign hideMark'.split(
      ' ',
    ),
  'w:sectPr':
    'headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid printerSettings'.split(
      ' ',
    ),
  'w:style':
    'name aliases basedOn next link autoRedefine hidden uiPriority semiHidden unhideWhenUsed qFormat locked personal personalCompose personalReply rsid pPr rPr tblPr trPr tcPr tblStylePr'.split(
      ' ',
    ),
  'w:tblStylePr': 'pPr rPr tblPr trPr tcPr'.split(' '),
  'w:lvl':
    'start numFmt lvlRestart pStyle isLgl suff lvlText lvlPicBulletId legacy lvlJc pPr rPr'.split(
      ' ',
    ),
  'w:tblBorders': 'top left start bottom right end insideH insideV'.split(' '),
  'w:tcBorders': 'top left start bottom right end insideH insideV tl2br tr2bl'.split(' '),
  'w:pBdr': 'top left bottom right between bar'.split(' '),
  'w:tblCellMar': 'top left start bottom right end'.split(' '),
};

const { paragraph, table, table_row, table_cell, image } = schema.nodes;
const p = (content: string | PMNode[] = '', attrs: Record<string, unknown> = {}) =>
  paragraph.create(
    attrs,
    typeof content !== 'string' ? content : content === '' ? null : schema.text(content),
  );
const cell = (content: PMNode[] | string, attrs: Record<string, unknown> = {}) =>
  table_cell.create(attrs, typeof content === 'string' ? p(content) : content);

function everything(): PMNode {
  const base = createDocument({ locale: 'en-US', now: new Date('2026-01-02T03:04:05Z') });
  const { numbering, numId } = addList(docAttrs(base).numbering, numberLevels());
  const { marks } = schema;
  const picture = (wrap: string) =>
    image.create({
      src: PNG,
      width: 72,
      height: 36,
      alt: 'Dot',
      wrap,
      x: 10,
      y: 5,
      rotation: 90,
      crop: { top: 0.1, right: 0.1, bottom: 0.1, left: 0.1 },
      border: { width: 1, color: 'accent1' },
    });
  const nested = table.create(null, table_row.create(null, [cell('deep')]));
  const content = [
    p('Title', { style: 'Title' }),
    p('Heading', { style: 'Heading1', props: { keepNext: true } }),
    p(
      [
        schema.text('Every', [
          marks.bold.create(),
          marks.italic.create(),
          marks.underline.create({ style: 'double', color: 'accent2' }),
          marks.color.create({ value: 'accent2+40' }),
          marks.size.create({ pt: 14 }),
          marks.font.create({ family: 'Arial' }),
          marks.highlight.create({ value: 'yellow' }),
          marks.char_spacing.create({ pt: 1 }),
        ]),
        schema.text(' run', [marks.strike.create(), marks.caps.create()]),
        schema.nodes.tab.create(),
        schema.text('sup', [marks.vert_align.create({ value: 'superscript' })]),
        schema.nodes.hard_break.create(),
        schema.text('link', [marks.link.create({ href: 'https://example.com/?a=1&b=2' })]),
      ],
      {
        props: {
          align: 'center',
          spaceBefore: 6,
          spaceAfter: 12,
          indentLeft: 36,
          indentFirst: -18,
          line: 1.5,
          lineRule: 'auto',
          keepLines: true,
          shading: 'accent1+80',
          outlineLevel: 2,
          borders: { bottom: { style: 'single', width: 0.5, color: 'accent1', space: 1 } },
          tabs: [{ pos: 200, align: 'right', leader: 'dot' }],
        },
      },
    ),
    p('Item', { num: { numId, level: 0 } }),
    p('Item', { num: { numId, level: 1 } }),
    p([picture('inline'), picture('square'), picture('tight')]),
    p([picture('topBottom'), picture('behind'), picture('front')]),
    table.create({ style: 'TableGrid' }, [
      table_row.create({ header: true, height: 30, heightRule: 'atLeast', cantSplit: true }, [
        cell('Head', { colspan: 2, colwidth: [100, 100], background: 'accent1' }),
      ]),
      table_row.create(null, [
        cell('Tall', { rowspan: 2, valign: 'center' }),
        // A table can't be the last thing in a cell: the writer owes it a paragraph.
        cell([nested]),
      ]),
      table_row.create(null, [cell('End')]),
    ]),
    schema.nodes.page_break.create(),
    schema.nodes.text_box.create({ width: 144, height: 72 }, p('In a box')),
    p([
      schema.text('Noted'),
      schema.nodes.footnote.create({
        kind: 'foot',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Note' }] }],
      }),
      schema.nodes.footnote.create({ kind: 'end', content: [] }),
      schema.nodes.field.create({ type: 'PAGE', instr: ' PAGE ', result: '1' }),
    ]),
    schema.nodes.toc.create(null, [p('Heading', { style: 'TOC1' })]),
    p('The end'),
  ];
  return schema.nodes.doc.create({ ...base.attrs, numbering }, content);
}

function parts(doc: PMNode) {
  const files = unzip(writeDocx(doc));
  const xml = Object.fromEntries(
    Object.entries(files)
      .filter(([path]) => /\.(xml|rels)$/.test(path))
      .map(([path, bytes]) => [path, parseXml(text(bytes) ?? '')]),
  );
  return { files, xml };
}

const localName = (node: Element) => node.nodeName.replace(/^.*:/, '');

describe('what Word holds a package to', () => {
  const { files, xml } = parts(everything());
  const document = xml['word/document.xml']!;

  it('keeps properties in schema order', () => {
    const wrong: string[] = [];
    for (const [path, part] of Object.entries(xml)) {
      for (const [name, order] of Object.entries(ORDER)) {
        if (!order.length) continue;
        for (const node of findAll(part, name)) {
          // Word's later extensions, w14 and the like, go after; only the schema's own are sequenced.
          const seen = kids(node)
            .filter((child) => child.nodeName.startsWith('w:'))
            .map(localName);
          const places = seen.map((child) => order.indexOf(child));
          places.forEach((place, i) => {
            if (place === -1) wrong.push(`${path}: ${seen[i] ?? ''} isn't allowed in ${name}`);
            else if (i && place < (places[i - 1] ?? 0)) {
              wrong.push(`${path}: ${seen[i] ?? ''} after ${seen[i - 1] ?? ''} in ${name}`);
            }
          });
        }
      }
    }
    expect([...new Set(wrong)]).toEqual([]);
  });

  it('ends every cell with a paragraph, and gives every row a cell', () => {
    for (const tc of findAll(document, 'w:tc')) {
      expect(kids(tc).at(-1)?.nodeName).toBe('w:p');
      expect(kids(tc)[0]?.nodeName).toBe('w:tcPr');
    }
    for (const tr of findAll(document, 'w:tr')) {
      expect(kids(tr, 'w:tc').length).toBeGreaterThan(0);
    }
  });

  it('gives each table a grid matching its cells', () => {
    for (const tbl of findAll(document, 'w:tbl')) {
      const columns = kids(kids(tbl, 'w:tblGrid')[0], 'w:gridCol').length;
      for (const tr of kids(tbl, 'w:tr')) {
        const across = kids(tr, 'w:tc').reduce((sum, tc) => {
          const span = attr(findAll(kids(tc, 'w:tcPr')[0], 'w:gridSpan')[0], 'w:val');
          return sum + Number(span ?? 1);
        }, 0);
        expect(across).toBe(columns);
      }
    }
  });

  it('ends the body with the section', () => {
    expect(kids(findAll(document, 'w:body')[0]).at(-1)?.nodeName).toBe('w:sectPr');
  });

  it('types every part and relates to parts that exist', () => {
    const types = xml['[Content_Types].xml']!;
    const defaults = findAll(types, 'ct:Default').map((node) => node.getAttribute('Extension'));
    const overrides = findAll(types, 'ct:Override').map((node) => node.getAttribute('PartName'));
    for (const name of overrides) expect(files[(name ?? '').slice(1)]).toBeDefined();
    for (const path of Object.keys(files)) {
      if (path === '[Content_Types].xml') continue;
      const typed = overrides.includes(`/${path}`) || defaults.includes(path.split('.').pop() ?? '');
      expect(typed, path).toBe(true);
    }
    for (const [path, part] of Object.entries(xml)) {
      if (!path.endsWith('.rels')) continue;
      const folder = path.replace(/_rels\/[^/]*$/, '');
      const ids = new Set<string>();
      for (const rel of findAll(part, 'rel:Relationship')) {
        const id = rel.getAttribute('Id') ?? '';
        expect(ids.has(id), `${path} repeats ${id}`).toBe(false);
        ids.add(id);
        if (rel.getAttribute('TargetMode') === 'External') continue;
        const target = rel.getAttribute('Target') ?? '';
        const full = target.startsWith('/') ? target.slice(1) : folder + target;
        expect(files[full], `${path} points at ${full}`).toBeDefined();
      }
    }
  });

  it('resolves every r:id used in the document', () => {
    const rels = findAll(xml['word/_rels/document.xml.rels'], 'rel:Relationship').map((rel) =>
      rel.getAttribute('Id'),
    );
    const used = (text(files['word/document.xml']) ?? '').matchAll(/r:(?:id|embed)="([^"]+)"/g);
    for (const [, id] of used) expect(rels).toContain(id);
  });

  it('defines every style it refers to', () => {
    const styles = xml['word/styles.xml']!;
    const ids = new Set(findAll(styles, 'w:style').map((style) => attr(style, 'w:styleId')));
    for (const name of ['w:pStyle', 'w:rStyle', 'w:tblStyle']) {
      for (const node of findAll(document, name)) {
        expect(ids, `${name} ${attr(node, 'w:val') ?? ''}`).toContain(attr(node, 'w:val'));
      }
    }
    const based = findAll(styles, 'w:basedOn').map((node) => attr(node, 'w:val'));
    for (const id of based) expect(ids).toContain(id);
  });

  it('points list paragraphs at numbering that exists', () => {
    const numbering = xml['word/numbering.xml']!;
    const nums = findAll(numbering, 'w:num').map((node) => attr(node, 'w:numId'));
    for (const node of findAll(document, 'w:numId')) expect(nums).toContain(attr(node, 'w:val'));
    // Every abstract number comes before every num, as Word requires.
    const names = kids(numbering.documentElement).map((node) => node.nodeName);
    expect(names.lastIndexOf('w:abstractNum')).toBeLessThan(names.indexOf('w:num'));
  });

  it('gives each drawing its own id and pairs its bookmarks', () => {
    const ids = findAll(document, 'wp:docPr').map((node) => node.getAttribute('id'));
    expect(ids.length).toBeGreaterThan(5);
    expect(new Set(ids).size).toBe(ids.length);
    const starts = findAll(document, 'w:bookmarkStart').map((node) => attr(node, 'w:id'));
    const ends = findAll(document, 'w:bookmarkEnd').map((node) => attr(node, 'w:id'));
    expect([...starts].sort()).toEqual([...ends].sort());
  });

  it('balances every field', () => {
    const chars = findAll(document, 'w:fldChar').map((node) => attr(node, 'w:fldCharType'));
    expect(chars.filter((type) => type === 'begin').length).toBe(
      chars.filter((type) => type === 'end').length,
    );
  });

  it('comes back the same when read, and again when written', () => {
    const first = everything();
    const read = readDocx(writeDocx(first));
    expect(read.textContent).toBe(first.textContent);
    const images: PMNode[] = [];
    read.descendants((node) => {
      if (node.type === image) images.push(node);
    });
    expect(images.map((node) => node.attrs.wrap as string)).toEqual([
      'inline',
      'square',
      'tight',
      'topBottom',
      'behind',
      'front',
    ]);
    expect(images[1]?.attrs).toMatchObject({
      alt: 'Dot',
      width: 72,
      height: 36,
      rotation: 90,
      border: { width: 1, color: 'accent1' },
    });
    const crop = images[1]?.attrs.crop as Record<string, number>;
    expect(crop.left).toBeCloseTo(0.1);
    expect(readDocx(writeDocx(read)).textContent).toBe(first.textContent);
    expect(writeDocx(readDocx(writeDocx(read))).length).toBeGreaterThan(0);
  });
});
