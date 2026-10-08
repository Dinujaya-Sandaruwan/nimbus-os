import { cellName } from '../../shared/model/address';
import type { Note } from '../../shared/model/note';
import { parseSqref } from '../../shared/model/rangeList';
import type {
  SheetReadContext,
  SheetWriteContext,
  XlsxExtension,
} from '../../shared/ooxml/extension';
import {
  attr,
  el,
  findAll,
  kids,
  NS,
  numAttr,
  part,
  relAttr,
  text,
  textOf,
} from '../../shared/ooxml/xml';

import { isPlaceholder, placeholder, readThreads, writePersons, writeThreads } from './threadsXlsx';

export const REL_COMMENTS =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments';
export const REL_VML =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing';
const COMMENTS_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml';
const VML_TYPE = 'application/vnd.openxmlformats-officedocument.vmlDrawing';

/** A legacy comment: a note, or a thread's stand-in. */
type Legacy = Pick<Note, 'row' | 'col' | 'author' | 'text' | 'visible'>;

/** The runs Excel writes a note as: its author in bold, then the text on the next line. */
const FONT = el('sz', { val: 9 }) + el('color', { indexed: 81 }) + el('rFont', { val: 'Tahoma' });
const run = (value: string, bold = false) =>
  el(
    'r',
    {},
    el('rPr', {}, bold && el('b', {}), FONT),
    el('t', { 'xml:space': 'preserve' }, text(value)),
  );

function writeComments(notes: readonly Legacy[]): string {
  const authors = [...new Set(notes.map((note) => note.author))];
  return part(
    el(
      'comments',
      { xmlns: NS.main },
      el('authors', {}, ...authors.map((author) => el('author', {}, text(author)))),
      el(
        'commentList',
        {},
        ...notes.map((note) =>
          el(
            'comment',
            { ref: cellName(note.row, note.col), authorId: authors.indexOf(note.author) },
            el(
              'text',
              {},
              note.author ? [run(`${note.author}:`, true), run(`\n${note.text}`)] : run(note.text),
            ),
          ),
        ),
      ),
    ),
  );
}

/**
 * The VML shapes Excel draws notes with: each note's yellow box, where it
 * sits and whether it shows all the time. Excel won't show notes without it.
 */
function writeVml(notes: readonly Legacy[], index: number): string {
  const block = index + 1;
  const shapes = notes.map((note, i) => {
    const anchor = [
      note.col + 1,
      15,
      Math.max(0, note.row - 1),
      10,
      note.col + 3,
      15,
      note.row + 3,
      4,
    ];
    const visibility = note.visible ? 'visible' : 'hidden';
    return (
      `<v:shape id="_x0000_s${String(block * 1024 + i + 1)}" type="#_x0000_t202" ` +
      `style="position:absolute;margin-left:59.25pt;margin-top:1.5pt;width:108pt;height:59.25pt;` +
      `z-index:${String(i + 1)};visibility:${visibility}" fillcolor="#ffffe1" o:insetmode="auto">` +
      '<v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/>' +
      '<v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto">' +
      '<div style="text-align:left"></div></v:textbox>' +
      '<x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/>' +
      `<x:Anchor>${anchor.join(', ')}</x:Anchor><x:AutoFill>False</x:AutoFill>` +
      `<x:Row>${String(note.row)}</x:Row><x:Column>${String(note.col)}</x:Column>` +
      `${note.visible ? '<x:Visible/>' : ''}</x:ClientData></v:shape>`
    );
  });
  return (
    '<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" ' +
    'xmlns:x="urn:schemas-microsoft-com:office:excel">' +
    `<o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="${String(block)}"/></o:shapelayout>` +
    '<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" ' +
    'path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/>' +
    '<v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>' +
    shapes.join('') +
    '</xml>'
  );
}

function writeNotes(ctx: SheetWriteContext): string | undefined {
  const threads = ctx.sheet.comments ?? [];
  if (threads.length) writeThreads(ctx, threads);
  const notes: Legacy[] = [
    ...(ctx.sheet.notes ?? []),
    ...threads.map((thread) => ({ row: thread.row, col: thread.col, ...placeholder(thread) })),
  ].sort((a, b) => a.row - b.row || a.col - b.col);
  if (!notes.length) return undefined;
  const comments = ctx.pkg.freePath('xl/comments', '.xml');
  ctx.pkg.addPart(comments, COMMENTS_TYPE, writeComments(notes));
  ctx.addRel(REL_COMMENTS, comments);
  const vml = ctx.pkg.freePath('xl/drawings/vmlDrawing', '.vml');
  ctx.pkg.addPart(vml, VML_TYPE, new TextEncoder().encode(writeVml(notes, ctx.index)));
  return el('legacyDrawing', { 'r:id': ctx.addRel(REL_VML, vml) });
}

/**
 * The cells whose notes show all the time, from the VML drawing. Read as
 * text, since Excel's VML isn't always well-formed XML.
 */
function visibleNotes(ctx: SheetReadContext, elements: Element[]): Set<string> {
  const shown = new Set<string>();
  for (const element of elements) {
    const rel = ctx.rels.get(relAttr(element) ?? '');
    const bytes = rel && ctx.pkg.bytes(rel.target);
    if (!bytes) continue;
    const vml = new TextDecoder().decode(bytes);
    for (const [data] of vml.matchAll(
      /<x:ClientData[^>]*ObjectType="Note"[^]*?<\/x:ClientData>/g,
    )) {
      if (!/<x:Visible\s*\/?>/.test(data)) continue;
      const row = /<x:Row>\s*(\d+)/.exec(data)?.[1];
      const col = /<x:Column>\s*(\d+)/.exec(data)?.[1];
      if (row && col) shown.add(`${row},${col}`);
    }
  }
  return shown;
}

function readNotes(elements: Element[], ctx: SheetReadContext): void {
  const shown = visibleNotes(ctx, elements);
  const notes: Note[] = [];
  for (const rel of ctx.rels.values()) {
    if (rel.type !== REL_COMMENTS) continue;
    const root = ctx.pkg.xml(rel.target)?.documentElement;
    const authors = kids(kids(root, 'authors')[0], 'author').map(textOf);
    for (const comment of findAll(root, 'comment')) {
      const ref = parseSqref(attr(comment, 'ref'))[0];
      if (!ref) continue;
      const cell = { row: ref.top, col: ref.left };
      const author = authors[numAttr(comment, 'authorId') ?? -1] ?? '';
      if (isPlaceholder(author)) continue;
      const runs = findAll(kids(comment, 'text')[0], 't').map(textOf).join('');
      const signed = author && runs.startsWith(`${author}:`);
      const text = signed ? runs.slice(author.length + 1).replace(/^\r?\n/, '') : runs;
      notes.push({
        row: cell.row,
        col: cell.col,
        author,
        text,
        ...(shown.has(`${String(cell.row)},${String(cell.col)}`) && { visible: true }),
      });
    }
  }
  if (notes.length) ctx.sheet.notes = notes;
  const threads = readThreads(ctx);
  if (threads.length) ctx.sheet.comments = threads;
}

/**
 * Notes in Excel files: each sheet's `xl/commentsN.xml` (authors and the
 * notes' text, the author's name in bold first as Excel writes it) and
 * the legacy VML drawing Excel draws them with, which also says which
 * ones show all the time. The worksheet points at the drawing with
 * `<legacyDrawing>`; the comments part hangs off the sheet's relationships.
 */
export const notesXlsx: XlsxExtension = {
  name: 'notes',
  worksheet: {
    legacyDrawing: { read: readNotes, write: writeNotes },
  },
  writePackage: writePersons,
};
