import type {
  CommentReply,
  CommentThread,
  HeaderKind,
  HeaderSet,
} from '../../../shared/model/types';
import { REL } from '../write/context';
import { attr, findAll, kids } from '../xml';

import { forPart, readXml, type ReadContext, type Rel } from './context';

/**
 * The stories outside the body: headers and footers, each read in its
 * own part with its own relationships; the notes, found by id when the
 * body refers to them; and the comments, gathered into threads by Word
 * 2013's record of which answer which.
 */

/** A header or footer for each kind the section refers to, as ProseMirror JSON. */
export function readHeaders(
  refs: Partial<Record<HeaderKind, string>>,
  context: ReadContext,
): HeaderSet {
  const set: HeaderSet = {};
  for (const [kind, id] of Object.entries(refs) as [HeaderKind, string][]) {
    const rel = context.rels.get(id);
    const root = rel && !rel.external ? readXml(context.files, rel.target)?.documentElement : null;
    if (!rel || !root) continue;
    const blocks = context.blocks(kids(root), forPart(context, rel.target));
    if (blocks.length) set[kind] = blocks.map((block) => block.toJSON() as unknown);
  }
  return set;
}

const partOf = (rels: Map<string, Rel>, type: string) =>
  [...rels.values()].find((rel) => rel.type === type && !rel.external)?.target;

/** The notes parts, each note by its id; the separators Word keeps there are left out. */
export function readNotes(
  files: Record<string, Uint8Array>,
  rels: Map<string, Rel>,
): ReadContext['notes'] {
  const read = (kind: 'foot' | 'end') => {
    const part = partOf(rels, REL[kind === 'foot' ? 'footnotes' : 'endnotes']);
    const byId = new Map<string, Element>();
    const root = part ? readXml(files, part)?.documentElement : undefined;
    for (const note of kids(root, kind === 'foot' ? 'w:footnote' : 'w:endnote')) {
      const type = attr(note, 'w:type');
      const id = attr(note, 'w:id');
      if (id !== null && (type === null || type === 'normal')) byId.set(id, note);
    }
    return { part: part ?? `word/${kind}notes.xml`, byId };
  };
  return { foot: read('foot'), end: read('end') };
}

interface ReadComment {
  wordId: string;
  author: string;
  initials: string;
  date: string;
  text: string[];
  /** The `w14:paraId` of its last paragraph, which commentsExtended refers to. */
  paraId: string | null;
}

function readComment(node: Element): ReadComment {
  const paragraphs = kids(node, 'w:p');
  return {
    wordId: attr(node, 'w:id') ?? '',
    author: attr(node, 'w:author') ?? '',
    initials: attr(node, 'w:initials') ?? '',
    date: attr(node, 'w:date') ?? '',
    text: paragraphs.map((p) =>
      findAll(p, 'w:t')
        .map((t) => t.textContent)
        .join(''),
    ),
    paraId: attr(paragraphs[paragraphs.length - 1], 'w14:paraId'),
  };
}

/**
 * The comment threads, and the thread each of Word's comment ids belongs
 * to. A reply joins the thread of the comment it answers; each thread is
 * numbered as Writer numbers them, its replies after it.
 */
export function readComments(
  files: Record<string, Uint8Array>,
  rels: Map<string, Rel>,
): { threads: Record<string, CommentThread>; ids: Map<string, string> } {
  const threads: Record<string, CommentThread> = {};
  const ids = new Map<string, string>();
  const part = partOf(rels, REL.comments);
  const root = part ? readXml(files, part)?.documentElement : undefined;
  const comments = kids(root, 'w:comment').map(readComment);
  if (!comments.length) return { threads, ids };

  const extendedPart = partOf(rels, REL.commentsExtended);
  const extended = extendedPart ? readXml(files, extendedPart) : null;
  const parents = new Map<string, string>();
  const done = new Set<string>();
  for (const entry of findAll(extended, 'w15:commentEx')) {
    const paraId = attr(entry, 'w15:paraId');
    if (!paraId) continue;
    const parent = attr(entry, 'w15:paraIdParent');
    if (parent) parents.set(paraId, parent);
    const value = attr(entry, 'w15:done');
    if (value === '1' || value === 'true') done.add(paraId);
  }

  const byParaId = new Map<string, CommentThread>();
  for (const comment of comments) {
    const parent = comment.paraId ? parents.get(comment.paraId) : undefined;
    const thread = parent ? byParaId.get(parent) : undefined;
    const reply: CommentReply = {
      id: '',
      author: comment.author,
      initials: comment.initials,
      date: comment.date,
      text: comment.text,
    };
    if (thread) {
      reply.id = `${thread.id}.${String(thread.replies.length + 1)}`;
      thread.replies.push(reply);
      ids.set(comment.wordId, thread.id);
      // A reply to a reply answers the same thread.
      if (comment.paraId) byParaId.set(comment.paraId, thread);
      continue;
    }
    const id = String(Object.keys(threads).length);
    const root: CommentThread = {
      ...reply,
      id,
      resolved: !!comment.paraId && done.has(comment.paraId),
      replies: [],
    };
    threads[id] = root;
    ids.set(comment.wordId, id);
    if (comment.paraId) byParaId.set(comment.paraId, root);
  }
  return { threads, ids };
}
