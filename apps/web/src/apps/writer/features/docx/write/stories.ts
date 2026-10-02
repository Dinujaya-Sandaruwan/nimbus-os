import { Fragment } from 'prosemirror-model';

import { schema } from '../../../shared/model/schema';
import type { CommentReply, HeaderKind, HeaderSet } from '../../../shared/model/types';
import { el, escapeXml, part, xmlns } from '../xml';

import { forPart, Rels, STORY_NS, type NoteXml, type WriteContext } from './context';
import { run } from './runs';

/**
 * The stories outside the body: headers and footers, each a part of its
 * own with its own relationships; the footnotes and endnotes, gathered as
 * the body was written; and the comments, with Word 2013's record of
 * which answer which and which are resolved.
 */

export interface StoryPart {
  /** Path under `word/`. */
  name: string;
  xml: string;
  rels: Rels;
}

function storyContent(json: unknown): Fragment | null {
  if (!Array.isArray(json) || !json.length) return null;
  try {
    return Fragment.fromJSON(schema, json);
  } catch {
    return null;
  }
}

/** Header or footer parts, numbered on from `first`, with the kinds they're for. */
export function headerParts(
  set: HeaderSet,
  root: 'hdr' | 'ftr',
  first: number,
  context: WriteContext,
): { kind: HeaderKind; part: StoryPart }[] {
  const parts: { kind: HeaderKind; part: StoryPart }[] = [];
  for (const kind of ['default', 'first', 'even'] as const) {
    const content = storyContent(set[kind]);
    if (!content) continue;
    const rels = new Rels();
    const body = context.blocks(content, forPart(context, rels));
    const name = `${root === 'hdr' ? 'header' : 'footer'}${String(first + parts.length)}.xml`;
    parts.push({ kind, part: { name, xml: part(el(`w:${root}`, STORY_NS, body)), rels } });
  }
  return parts;
}

/** Word's lines between the text and the notes, and above notes carried to the next page. */
const separators = (tag: 'footnote' | 'endnote') =>
  (['separator', 'continuationSeparator'] as const)
    .map((type, i) =>
      el(
        `w:${tag}`,
        { 'w:type': type, 'w:id': i - 1 },
        el(
          'w:p',
          {},
          el('w:pPr', {}, el('w:spacing', { 'w:after': 0, 'w:line': 240, 'w:lineRule': 'auto' })),
          run('', el(`w:${type}`)),
        ),
      ),
    )
    .join('');

export function notesPart(kind: 'foot' | 'end', notes: NoteXml[]): string {
  const tag = kind === 'foot' ? 'footnote' : 'endnote';
  return part(
    el(
      `w:${tag}s`,
      STORY_NS,
      separators(tag),
      notes.map((note) => el(`w:${tag}`, { 'w:id': note.id }, note.body)),
    ),
  );
}

/** A comment paragraph's `w14:paraId`: eight hex digits below 0x80000000. */
const paraId = (index: number) => (index + 1).toString(16).padStart(8, '0').toUpperCase();

interface WrittenComment {
  id: number;
  reply: CommentReply;
  paraId: string;
  parent?: string;
  done: boolean;
}

/** The comments met in the body, the threads' first comments before their replies. */
function writtenComments(context: WriteContext): WrittenComment[] {
  const written: WrittenComment[] = [];
  for (const [threadId, ids] of context.comments) {
    const thread = context.attrs.comments[threadId];
    if (!thread) continue;
    const first = paraId(written.length);
    [thread, ...thread.replies].forEach((reply, i) => {
      const id = ids[i];
      if (id === undefined) return;
      written.push({
        id,
        reply,
        paraId: i === 0 ? first : paraId(written.length),
        parent: i === 0 ? undefined : first,
        done: thread.resolved,
      });
    });
  }
  return written;
}

function comment({ id, reply, paraId: last }: WrittenComment): string {
  const paragraphs = reply.text.length ? reply.text : [''];
  return el(
    'w:comment',
    {
      'w:id': id,
      'w:author': reply.author || 'Unknown',
      'w:date': reply.date || undefined,
      'w:initials': reply.initials || undefined,
    },
    paragraphs.map((text, i) =>
      el(
        'w:p',
        // Replies and resolving refer to a comment by its last paragraph.
        i === paragraphs.length - 1 ? { 'w14:paraId': last, 'w14:textId': '77777777' } : {},
        '<w:pPr><w:pStyle w:val="CommentText"/></w:pPr>',
        i === 0 && run('<w:rPr><w:rStyle w:val="CommentReference"/></w:rPr>', '<w:annotationRef/>'),
        text && run('', `<w:t xml:space="preserve">${escapeXml(text)}</w:t>`),
      ),
    ),
  );
}

/** `comments.xml` and `commentsExtended.xml`, or null when the body has no comments. */
export function commentParts(context: WriteContext): { comments: string; extended: string } | null {
  const written = writtenComments(context);
  if (!written.length) return null;
  return {
    comments: part(el('w:comments', STORY_NS, written.map(comment))),
    extended: part(
      el(
        'w15:commentsEx',
        { ...xmlns('mc', 'w15'), 'mc:Ignorable': 'w15' },
        written.map((entry) =>
          el('w15:commentEx', {
            'w15:paraId': entry.paraId,
            'w15:paraIdParent': entry.parent,
            'w15:done': entry.done ? 1 : 0,
          }),
        ),
      ),
    ),
  };
}
