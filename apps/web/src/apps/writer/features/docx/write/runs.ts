import { Fragment, type Mark, type Node as PMNode } from 'prosemirror-model';

import { characterStyle, directRun } from '../../../shared/model/runs';
import { schema } from '../../../shared/model/schema';
import type { RunProps } from '../../../shared/model/types';
import { el, escapeXml, join, type Markup } from '../xml';

import { forPart, REL, type CommentState, type WriteContext } from './context';
import { picture } from './drawings';
import { rPr } from './properties';

/**
 * A paragraph's inline content as runs. Links wrap their runs in
 * `w:hyperlink`, comments bracket theirs with range marks and end with a
 * reference, and tracked insertions and deletions wrap each run in
 * `w:ins` or `w:del`.
 */

/** How many pieces of inline content each comment covers, to end it after its last. */
export function countComments(doc: PMNode): CommentState {
  const left = new Map<string, number>();
  doc.descendants((node) => {
    for (const mark of node.marks)
      if (mark.type === schema.marks.comment) {
        const id = String(mark.attrs.id);
        left.set(id, (left.get(id) ?? 0) + 1);
      }
    return true;
  });
  return { left, open: new Set() };
}

const text = (value: string, deleted: boolean) =>
  `<w:${deleted ? 'delText' : 't'} xml:space="preserve">${escapeXml(value)}</w:${deleted ? 'delText' : 't'}>`;

export const run = (props: string, ...content: Markup[]) => `<w:r>${props}${join(content)}</w:r>`;

function field(node: PMNode, props: string, deleted: boolean): string {
  const instr = String(node.attrs.instr);
  const result = String(node.attrs.result);
  const char = (type: string) => run(props, el('w:fldChar', { 'w:fldCharType': type }));
  return join([
    char('begin'),
    run(
      props,
      `<w:${deleted ? 'delInstrText' : 'instrText'} xml:space="preserve"> ${escapeXml(instr)} </w:${deleted ? 'delInstrText' : 'instrText'}>`,
    ),
    char('separate'),
    result && run(props, text(result, deleted)),
    char('end'),
  ]);
}

/** A footnote or endnote reference, its text kept for the notes part. */
function noteReference(node: PMNode, context: WriteContext, props: RunProps): string {
  const kind = node.attrs.kind === 'end' ? 'end' : 'foot';
  const notes = context.notes[kind];
  const id = notes.length + 1;
  const custom = node.attrs.custom as string | null;
  const style = kind === 'foot' ? 'FootnoteReference' : 'EndnoteReference';
  const reference = el(`w:${kind}noteRef`);
  const lead = run(rPr({}, context.attrs.theme, style), reference);
  const body = noteBody(
    node.attrs.content as unknown,
    forPart(context, context.noteRels[kind]),
    kind === 'foot' ? 'FootnoteText' : 'EndnoteText',
    lead + run('', text(' ', false)),
  );
  notes.push({ id, body });
  return run(
    rPr(props, context.attrs.theme, style),
    el(`w:${kind}noteReference`, { 'w:customMarkFollows': custom ? 1 : undefined, 'w:id': id }),
    custom && text(custom, false),
  );
}

/**
 * A note's paragraphs with its reference mark leading the first, as Word
 * starts each note with the mark it's referred to by.
 */
function noteBody(json: unknown, context: WriteContext, style: string, lead: string): string {
  let content = Fragment.from(schema.nodes.paragraph.create({ style }));
  try {
    if (Array.isArray(json) && json.length) content = Fragment.fromJSON(schema, json);
  } catch {
    // A note that no longer fits the schema is written empty.
  }
  const first = content.firstChild;
  if (first?.type === schema.nodes.paragraph)
    return (
      context.paragraph(first, context, lead) + context.blocks(content.cut(first.nodeSize), context)
    );
  return `<w:p>${lead}</w:p>${context.blocks(content, context)}`;
}

/** One piece of inline content as runs, not yet wrapped for links or tracked changes. */
function inlineRuns(node: PMNode, context: WriteContext, deleted: boolean): string {
  const props = directRun(node.marks);
  const style = characterStyle(node.marks);
  const properties = rPr(props, context.attrs.theme, style);
  switch (node.type.name) {
    case 'text':
      return run(properties, text(node.text ?? '', deleted));
    case 'tab':
      return run(properties, '<w:tab/>');
    case 'hard_break':
      return run(properties, node.attrs.kind === 'column' ? '<w:br w:type="column"/>' : '<w:br/>');
    case 'image':
      return run(properties, picture(node, context));
    case 'field':
      return field(node, properties, deleted);
    case 'equation':
      return `<m:oMath><m:r><m:t>${escapeXml(String(node.attrs.latex))}</m:t></m:r></m:oMath>`;
    case 'footnote':
      return noteReference(node, context, props);
    case 'bookmark': {
      const id = context.next.bookmark++;
      return (
        el('w:bookmarkStart', { 'w:id': id, 'w:name': String(node.attrs.name) }) +
        el('w:bookmarkEnd', { 'w:id': id })
      );
    }
    default:
      return '';
  }
}

function tracked(markup: string, mark: Mark | undefined, name: string, context: WriteContext) {
  if (!mark || !markup) return markup;
  return el(
    name,
    {
      'w:id': context.next.change++,
      'w:author': String(mark.attrs.author || 'Unknown'),
      'w:date': String(mark.attrs.date) || undefined,
    },
    markup,
  );
}

const commentIds = (node: PMNode) =>
  node.marks
    .filter((mark) => mark.type === schema.marks.comment)
    .map((mark) => String(mark.attrs.id));

/** Word's ids for a thread, given out the first time the thread is met. */
function wordIds(thread: string, context: WriteContext): number[] {
  const known = context.comments.get(thread);
  if (known) return known;
  const replies = context.attrs.comments[thread]?.replies.length ?? 0;
  let next = 0;
  for (const ids of context.comments.values()) next += ids.length;
  const ids = Array.from({ length: replies + 1 }, (_, i) => next + i);
  context.comments.set(thread, ids);
  return ids;
}

const commentEnd = (ids: number[]) =>
  ids
    .map(
      (id) =>
        el('w:commentRangeEnd', { 'w:id': id }) + run('', el('w:commentReference', { 'w:id': id })),
    )
    .join('');

/** A paragraph's inline content, as the children of its `w:p` after the `w:pPr`. */
export function paragraphRuns(paragraph: PMNode, context: WriteContext): string {
  const comments = context.commentState;
  let out = '';
  let link: Mark | null = null;
  const closeLink = () => {
    if (link) out += '</w:hyperlink>';
    link = null;
  };
  paragraph.forEach((node) => {
    const nodeLink = node.marks.find((mark) => mark.type === schema.marks.link) ?? null;
    const known = comments ? commentIds(node).filter((id) => context.attrs.comments[id]) : [];
    if (nodeLink !== link && !(nodeLink && link?.eq(nodeLink))) {
      closeLink();
      if (nodeLink) {
        const href = String(nodeLink.attrs.href || '');
        const anchor = nodeLink.attrs.anchor as string | null;
        const id = !anchor && href ? context.rels.add(REL.hyperlink, href, true) : undefined;
        out += `<w:hyperlink${id ? ` r:id="${id}"` : ''}${anchor ? ` w:anchor="${escapeXml(anchor)}"` : ''}${nodeLink.attrs.title ? ` w:tooltip="${escapeXml(String(nodeLink.attrs.title))}"` : ''} w:history="1">`;
        link = nodeLink;
      }
    }
    for (const id of known)
      if (!comments?.open.has(id)) {
        comments?.open.add(id);
        out += wordIds(id, context)
          .map((wordId) => el('w:commentRangeStart', { 'w:id': wordId }))
          .join('');
      }

    const deletion = node.marks.find((mark) => mark.type === schema.marks.deletion);
    const insertion = node.marks.find((mark) => mark.type === schema.marks.insertion);
    const runs = inlineRuns(node, context, !!deletion);
    out += tracked(tracked(runs, insertion, 'w:ins', context), deletion, 'w:del', context);

    for (const id of known) {
      const left = (comments?.left.get(id) ?? 1) - 1;
      comments?.left.set(id, left);
      if (left > 0) continue;
      if (link) closeLink();
      comments?.open.delete(id);
      out += commentEnd(wordIds(id, context));
    }
  });
  closeLink();
  return out;
}
