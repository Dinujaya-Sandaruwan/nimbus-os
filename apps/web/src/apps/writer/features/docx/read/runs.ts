import type { Mark, Node as PMNode } from 'prosemirror-model';

import { schema, type FieldType } from '../../../shared/model/schema';
import { attr, findAll, isName, kid, kids, NS } from '../xml';

import { forPart, type OpenField, type ReadContext } from './context';
import { readDrawing, readVml, type Drawn } from './drawings';
import { runMarks } from './marks';
import { readRun } from './properties';

/**
 * A paragraph's runs as inline content. Links, revisions and comments
 * become marks on what they hold; a complex field, which may run across
 * paragraphs, is followed from its `begin` to its `end` and becomes a
 * field node, a link, or (for a table of contents) the entries themselves.
 */

export interface ReadInline {
  /** The inline content, split where page breaks fall. */
  segments: PMNode[][];
  /** Text boxes anchored in the paragraph. */
  boxes: PMNode[];
}

interface Walk {
  context: ReadContext;
  segments: PMNode[][];
  boxes: PMNode[];
  /** After a note's reference mark, whose following space Word writes and Writer doesn't keep. */
  afterNoteRef: boolean;
}

const FIELD_TYPES = new Set<string>([
  'PAGE',
  'NUMPAGES',
  'SECTIONPAGES',
  'DATE',
  'TIME',
  'CREATEDATE',
  'SAVEDATE',
  'AUTHOR',
  'TITLE',
  'SUBJECT',
  'KEYWORDS',
  'COMMENTS',
  'DOCPROPERTY',
  'LASTSAVEDBY',
  'FILENAME',
  'NUMWORDS',
  'NUMCHARS',
  'REF',
  'PAGEREF',
  'SEQ',
  'CITATION',
  'BIBLIOGRAPHY',
]);

/** Fields whose result is the document's own content: pictures, other files, generated tables. */
const PASS_FIELDS = new Set([
  'TOC',
  'TOA',
  'INDEX',
  'INCLUDEPICTURE',
  'INCLUDETEXT',
  'EMBED',
  'LINK',
  'SHAPE',
]);

const fieldType = (instr: string) => (/^\s*(\S+)/.exec(instr)?.[1] ?? '').toUpperCase();

/** A switch's quoted argument, such as `\l "Intro"`. */
const fieldSwitch = (instr: string, name: string) =>
  new RegExp(`\\\\${name}\\s+"([^"]*)"`).exec(instr)?.[1] ?? null;

function hyperlinkField(instr: string): Mark {
  const href = /HYPERLINK\s+"([^"]*)"/i.exec(instr)?.[1] ?? '';
  return schema.marks.link.create({
    href,
    anchor: fieldSwitch(instr, 'l'),
    title: fieldSwitch(instr, 'o'),
  });
}

/** Sets what a field's result becomes once its instruction is known. */
function settle(field: OpenField, context: ReadContext): void {
  const type = fieldType(field.instr);
  if (type === 'HYPERLINK') {
    field.mode = 'link';
    field.link = hyperlinkField(field.instr);
  } else if (PASS_FIELDS.has(type) || (type === 'PAGEREF' && context.inToc)) field.mode = 'pass';
  else field.mode = 'capture';
}

const withMarks = (base: readonly Mark[], extra: readonly Mark[]) => {
  let set = base;
  for (const mark of extra) set = mark.addToSet(set);
  return set;
};

/** The outermost field taking in its result as text, if any. */
const capturing = (fields: OpenField[]) =>
  fields.find((field) => field.mode === 'capture' && field.phase === 'result');

function emit(walk: Walk, node: PMNode): void {
  const { fields, comments } = walk.context.state;
  const capture = capturing(fields);
  if (capture) {
    if (node.isText) capture.result += node.text ?? '';
    else if (node.type === schema.nodes.tab) capture.result += '\t';
    else if (node.type === schema.nodes.field) capture.result += String(node.attrs.result);
    capture.marks ??= node.marks;
    return;
  }
  // Inside a field's instruction nothing shows.
  if (fields.some((field) => field.phase === 'instr')) return;
  const extra: Mark[] = [];
  for (const field of fields) if (field.link) extra.push(field.link);
  // A thread's replies have ranges of their own, most often the same as its first comment's.
  const threads = new Set([...comments].map((id) => walk.context.comments.get(id)));
  for (const id of threads) if (id) extra.push(schema.marks.comment.create({ id }));
  const marked = extra.length ? node.mark(withMarks(node.marks, extra)) : node;
  walk.segments[walk.segments.length - 1]?.push(marked);
}

function emitText(walk: Walk, value: string, marks: readonly Mark[]): void {
  let text = value;
  if (walk.afterNoteRef && text.startsWith(' ')) text = text.slice(1);
  walk.afterNoteRef = false;
  if (text) emit(walk, schema.text(text, marks));
}

function endField(walk: Walk): void {
  const field = walk.context.state.fields.pop();
  if (!field) return;
  if (field.phase === 'instr') settle(field, walk.context);
  if (field.mode !== 'capture') return;
  const type = fieldType(field.instr);
  emit(
    walk,
    schema.nodes.field.create(
      {
        type: (FIELD_TYPES.has(type) ? type : 'OTHER') as FieldType,
        instr: field.instr.trim(),
        result: field.result,
      },
      null,
      field.marks ?? [],
    ),
  );
}

function fieldChar(walk: Walk, node: Element, marks: readonly Mark[]): void {
  const { fields } = walk.context.state;
  const type = attr(node, 'w:fldCharType');
  if (type === 'begin')
    fields.push({ instr: '', phase: 'instr', mode: 'pass', result: '', marks, link: null });
  else if (type === 'separate') {
    const field = fields[fields.length - 1];
    if (field?.phase === 'instr') {
      field.phase = 'result';
      settle(field, walk.context);
    }
  } else if (type === 'end') endField(walk);
}

function noteReference(walk: Walk, node: Element, marks: readonly Mark[], custom: string) {
  const kind = isName(node, 'w:footnoteReference') ? 'foot' : 'end';
  const { context } = walk;
  const notes = context.notes[kind];
  const note = notes.byId.get(attr(node, 'w:id') ?? '');
  const content = note
    ? context
        .blocks(kids(note), forPart(context, notes.part))
        .map((block) => block.toJSON() as unknown)
    : [];
  // The reference's own style is the note mark's, which the node draws itself.
  const own = marks.filter(
    (mark) =>
      mark.type !== schema.marks.char_style ||
      !/^(Foot|End)noteReference$/.test(String(mark.attrs.id)),
  );
  emit(walk, schema.nodes.footnote.create({ kind, content, custom: custom || null }, null, own));
}

function drawn(walk: Walk, result: Drawn): void {
  if (result.inline) emit(walk, result.inline);
  if (result.box) walk.boxes.push(result.box);
}

/** The content of the choice Writer understands in markup compatibility's alternatives. */
function alternative(node: Element): Element[] {
  return kids(kid(node, 'mc:Choice') ?? kid(node, 'mc:Fallback'));
}

function readRunContent(walk: Walk, children: Element[], marks: readonly Mark[]): void {
  const { context } = walk;
  const skip = new Set<Element>();
  children.forEach((node, i) => {
    if (skip.has(node) || isName(node, 'w:rPr')) return;
    const name = node.namespaceURI === NS.w ? node.localName : '';
    if (isName(node, 'mc:AlternateContent')) {
      readRunContent(walk, alternative(node), marks);
      return;
    }
    switch (name) {
      case 't':
      case 'delText':
        emitText(walk, node.textContent, marks);
        return;
      case 'instrText':
      case 'delInstrText': {
        const field = context.state.fields[context.state.fields.length - 1];
        if (field?.phase === 'instr') field.instr += node.textContent;
        return;
      }
      case 'fldChar':
        fieldChar(walk, node, marks);
        return;
      case 'tab':
      case 'ptab':
        emit(walk, schema.nodes.tab.create(null, null, marks));
        return;
      case 'br': {
        const type = attr(node, 'w:type');
        if (type === 'page') walk.segments.push([]);
        else
          emit(
            walk,
            schema.nodes.hard_break.create(
              { kind: type === 'column' ? 'column' : 'line' },
              null,
              marks,
            ),
          );
        return;
      }
      case 'cr':
        emit(walk, schema.nodes.hard_break.create(null, null, marks));
        return;
      case 'sym': {
        let code = parseInt(attr(node, 'w:char') ?? '', 16);
        if (!Number.isFinite(code)) return;
        // Symbol fonts' private-use codes map onto their plain ones.
        if (code >= 0xf000) code -= 0xf000;
        const font = attr(node, 'w:font');
        const symbolMarks = font
          ? withMarks(marks, [schema.marks.font.create({ family: font })])
          : marks;
        emitText(walk, String.fromCharCode(code), symbolMarks);
        return;
      }
      case 'noBreakHyphen':
        emitText(walk, '‑', marks);
        return;
      case 'softHyphen':
        emitText(walk, '­', marks);
        return;
      case 'drawing':
        drawn(walk, readDrawing(node, context, marks));
        return;
      case 'pict':
      case 'object':
        drawn(walk, readVml(node, context, marks));
        return;
      case 'footnoteReference':
      case 'endnoteReference': {
        // A custom mark is the text that follows the reference in its run.
        let custom = '';
        if (
          attr(node, 'w:customMarkFollows') === '1' ||
          attr(node, 'w:customMarkFollows') === 'true'
        )
          for (const next of children.slice(i + 1))
            if (next.localName === 't') {
              custom += next.textContent;
              skip.add(next);
            }
        noteReference(walk, node, marks, custom);
        return;
      }
      case 'footnoteRef':
      case 'endnoteRef':
        walk.afterNoteRef = true;
        return;
      case 'ruby':
        readInlineContent(walk, kids(kid(node, 'w:rubyBase')), []);
        return;
    }
  });
}

/** A revision's author, date and id, as its mark keeps them. */
const revision = (node: Element) => ({
  author: attr(node, 'w:author') ?? '',
  date: attr(node, 'w:date') ?? '',
  id: attr(node, 'w:id') ?? '',
});

function hyperlink(node: Element, context: ReadContext): Mark | null {
  const id = attr(node, 'r:id');
  const rel = id ? context.rels.get(id) : undefined;
  const anchor = attr(node, 'w:anchor');
  if (!rel && !anchor) return null;
  return schema.marks.link.create({
    href: rel?.target ?? '',
    anchor,
    title: attr(node, 'w:tooltip'),
  });
}

function equation(walk: Walk, math: Element): void {
  const latex = findAll(math, 'm:t')
    .map((node) => node.textContent)
    .join('');
  emit(walk, schema.nodes.equation.create({ latex }));
}

/** A paragraph's children, or those of what wraps runs in it (a link, a revision, a control). */
function readInlineContent(walk: Walk, children: Element[], outer: readonly Mark[]): void {
  const { context } = walk;
  for (const node of children) {
    if (isName(node, 'w:r')) {
      const { run, style } = readRun(kid(node, 'w:rPr'));
      readRunContent(walk, kids(node), withMarks(runMarks(run, style), outer));
    } else if (isName(node, 'w:hyperlink')) {
      const link = hyperlink(node, context);
      readInlineContent(walk, kids(node), link ? withMarks(outer, [link]) : outer);
    } else if (isName(node, 'w:ins') || isName(node, 'w:moveTo')) {
      readInlineContent(
        walk,
        kids(node),
        withMarks(outer, [schema.marks.insertion.create(revision(node))]),
      );
    } else if (isName(node, 'w:del') || isName(node, 'w:moveFrom')) {
      readInlineContent(
        walk,
        kids(node),
        withMarks(outer, [schema.marks.deletion.create(revision(node))]),
      );
    } else if (isName(node, 'w:fldSimple')) {
      const field: OpenField = {
        instr: attr(node, 'w:instr') ?? '',
        phase: 'result',
        mode: 'pass',
        result: '',
        marks: null,
        link: null,
      };
      settle(field, context);
      context.state.fields.push(field);
      readInlineContent(walk, kids(node), outer);
      endField(walk);
    } else if (isName(node, 'w:bookmarkStart')) {
      const name = attr(node, 'w:name');
      if (name && name !== '_GoBack') emit(walk, schema.nodes.bookmark.create({ name }));
    } else if (isName(node, 'w:commentRangeStart')) {
      const id = attr(node, 'w:id') ?? '';
      if (context.comments.has(id)) context.state.comments.add(id);
    } else if (isName(node, 'w:commentRangeEnd')) {
      context.state.comments.delete(attr(node, 'w:id') ?? '');
    } else if (isName(node, 'm:oMath')) equation(walk, node);
    else if (isName(node, 'm:oMathPara'))
      for (const math of kids(node, 'm:oMath')) equation(walk, math);
    else if (isName(node, 'w:sdt')) readInlineContent(walk, kids(kid(node, 'w:sdtContent')), outer);
    else if (isName(node, 'mc:AlternateContent')) readInlineContent(walk, alternative(node), outer);
    else if (
      isName(node, 'w:smartTag') ||
      isName(node, 'w:customXml') ||
      isName(node, 'w:dir') ||
      isName(node, 'w:bdo')
    )
      readInlineContent(walk, kids(node), outer);
  }
}

/** A `w:p`'s content after its properties. */
export function readInline(paragraph: Element, context: ReadContext): ReadInline {
  const walk: Walk = { context, segments: [[]], boxes: [], afterNoteRef: false };
  readInlineContent(walk, kids(paragraph), []);
  // A field that captures its result as text doesn't reach past its paragraph: what it took shows as it was.
  const { fields } = context.state;
  const open = capturing(fields);
  if (open) {
    const { result, marks } = open;
    for (const field of fields) if (field.mode === 'capture') field.mode = 'pass';
    open.result = '';
    if (result) emit(walk, schema.text(result, marks ?? []));
  }
  return { segments: walk.segments, boxes: walk.boxes };
}
