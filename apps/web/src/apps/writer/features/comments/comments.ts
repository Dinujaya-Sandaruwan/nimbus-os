import type { Node as PMNode } from 'prosemirror-model';
import { TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';

import { wordAt } from '../../shared/editor/word';
import { docAttrs } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';
import type { CommentReply, CommentThread } from '../../shared/model/types';

/** The Comments pane's name in the store. */
export const COMMENTS_PANE = 'comments';

/** Who writes a comment, as its card shows them. */
export interface Author {
  name: string;
  initials: string;
}

/** The text a comment is on: from the start of its first run to the end of its last. */
export interface CommentSpan {
  id: string;
  from: number;
  to: number;
}

/** "Ada Lovelace" → "AL": the letters Word puts in a comment's picture. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.map((word) => word[0]?.toUpperCase() ?? '').join('') || '?';
}

/** A date as the document keeps it: to the second, in UTC. */
export function stamp(now: Date): string {
  return now.toISOString().replace(/\.\d+Z$/, 'Z');
}

export function threadsOf(doc: PMNode): Record<string, CommentThread> {
  return docAttrs(doc).comments;
}

/** Every comment's span, in the order they start, as the Comments pane lists them. */
export function commentSpans(doc: PMNode): CommentSpan[] {
  const spans = new Map<string, CommentSpan>();
  doc.descendants((node, pos) => {
    for (const mark of node.marks) {
      if (mark.type !== schema.marks.comment) continue;
      const id = String(mark.attrs.id);
      const span = spans.get(id);
      if (span) span.to = pos + node.nodeSize;
      else spans.set(id, { id, from: pos, to: pos + node.nodeSize });
    }
  });
  return [...spans.values()];
}

/** The comment the cursor is in: the one that starts last, when comments overlap. */
export function commentAt(state: EditorState): string | null {
  const { from } = state.selection;
  let found: CommentSpan | null = null;
  for (const span of commentSpans(state.doc)) {
    if (span.from <= from && from <= span.to && (!found || span.from >= found.from)) found = span;
  }
  return found?.id ?? null;
}

/** Where a new comment goes: the selection, or the word at the cursor. */
function commentRange(state: EditorState): { from: number; to: number } | null {
  const { empty, from, to, $from } = state.selection;
  if (!empty) return state.doc.textBetween(from, to, '', '￼').trim() ? { from, to } : null;
  return $from.parent.inlineContent ? wordAt($from) : null;
}

function withThreads(tr: Transaction, threads: Record<string, CommentThread>): Transaction {
  return tr.setDocAttribute('comments', threads);
}

/**
 * Insert ▸ Comment (Ctrl+Alt+M): a comment on the selection, or on the
 * word at the cursor, with no text yet. The Comments pane shows it as a
 * draft to write in; Cancel takes it away again.
 */
export function newComment(author: Author, now = new Date()): Command {
  return (state, dispatch) => {
    const range = commentRange(state);
    if (!range) return false;
    if (!dispatch) return true;
    const threads = threadsOf(state.doc);
    const id = String(
      Math.max(-1, ...Object.keys(threads).map(Number).filter(Number.isFinite)) + 1,
    );
    const thread: CommentThread = {
      id,
      author: author.name,
      initials: author.initials,
      date: stamp(now),
      text: [''],
      resolved: false,
      replies: [],
    };
    const tr = state.tr.addMark(range.from, range.to, schema.marks.comment.create({ id }));
    dispatch(withThreads(tr, { ...threads, [id]: thread }).scrollIntoView());
    return true;
  };
}

/** Whether a comment has yet to be written: no text and no replies. */
export function isDraft(thread: CommentThread): boolean {
  return !thread.text.join('').trim() && !thread.replies.length;
}

/** Changes a thread in the document's comments, or refuses when it isn't there. */
function changeThread(id: string, change: (thread: CommentThread) => CommentThread): Command {
  return (state, dispatch) => {
    const threads = threadsOf(state.doc);
    const thread = threads[id];
    if (!thread) return false;
    dispatch?.(withThreads(state.tr, { ...threads, [id]: change(thread) }));
    return true;
  };
}

/** Plain paragraphs, as a comment keeps them, from what's typed in its box. */
export function paragraphsOf(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').trim().split('\n');
}

/** Posts or changes a comment's text, or a reply's. */
export function editComment(id: string, text: string[], replyId?: string): Command {
  return changeThread(id, (thread) =>
    replyId === undefined
      ? { ...thread, text }
      : {
          ...thread,
          replies: thread.replies.map((reply) =>
            reply.id === replyId ? { ...reply, text } : reply,
          ),
        },
  );
}

/** Adds a reply to the foot of a comment's conversation. */
export function replyTo(id: string, author: Author, text: string[], now = new Date()): Command {
  return changeThread(id, (thread) => {
    const reply: CommentReply = {
      id: `${id}.${String(Math.max(0, ...thread.replies.map((r) => Number(r.id.split('.')[1]) || 0)) + 1)}`,
      author: author.name,
      initials: author.initials,
      date: stamp(now),
      text,
    };
    return { ...thread, replies: [...thread.replies, reply] };
  });
}

/** Resolve thread, or Reopen: a resolved comment is kept but no longer marks its text. */
export function resolveComment(id: string, resolved: boolean): Command {
  return changeThread(id, (thread) => ({ ...thread, resolved }));
}

/** Removes a comment's mark from all the text it's on. */
function unmark(tr: Transaction, id: string): void {
  tr.doc.descendants((node, pos) => {
    const mark = node.marks.find((m) => m.type === schema.marks.comment && m.attrs.id === id);
    if (mark) tr.removeMark(pos, pos + node.nodeSize, mark);
  });
}

/** Deletes a whole conversation and its mark, or one reply in it. */
export function deleteComment(id: string, replyId?: string): Command {
  if (replyId !== undefined)
    return changeThread(id, (thread) => ({
      ...thread,
      replies: thread.replies.filter((reply) => reply.id !== replyId),
    }));
  return (state, dispatch) => {
    const threads = threadsOf(state.doc);
    const spanned = commentSpans(state.doc).some((span) => span.id === id);
    if (!threads[id] && !spanned) return false;
    if (dispatch) {
      const tr = state.tr;
      unmark(tr, id);
      const rest = Object.fromEntries(Object.entries(threads).filter(([key]) => key !== id));
      dispatch(withThreads(tr, rest));
    }
    return true;
  };
}

/** Selects the text a comment is on, as clicking its card in the pane does. */
export function selectComment(id: string): Command {
  return (state, dispatch) => {
    const span = commentSpans(state.doc).find((candidate) => candidate.id === id);
    if (!span) return false;
    dispatch?.(
      state.tr.setSelection(TextSelection.create(state.doc, span.from, span.to)).scrollIntoView(),
    );
    return true;
  };
}

/** When a comment was written, as its card says it: the time today, else the date. */
export function commentTime(date: string, now = new Date(), locale?: string): string {
  const when = new Date(date);
  if (Number.isNaN(when.getTime())) return '';
  const today = when.toDateString() === now.toDateString();
  return today
    ? when.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
    : when.toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        ...(when.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
      });
}
