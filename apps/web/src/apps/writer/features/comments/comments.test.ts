import type { Command } from 'prosemirror-state';
import { EditorState, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import {
  commentAt,
  commentSpans,
  deleteComment,
  editComment,
  initialsOf,
  isDraft,
  newComment,
  paragraphsOf,
  replyTo,
  resolveComment,
  threadsOf,
} from './comments';

const ada = { name: 'Ada Lovelace', initials: 'AL' };
const now = new Date('2026-09-29T10:15:30.123Z');

/** "Hello world" then "Second", the selection from `from` to `to`. */
function stateAt(from: number, to = from) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style: 'Normal' }, schema.text('Hello world')),
    schema.nodes.paragraph.create({ style: 'Normal' }, schema.text('Second')),
  ]);
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

describe('newComment', () => {
  it('comments on the selection, as an unwritten draft', () => {
    const next = apply(stateAt(1, 6), newComment(ada, now));
    expect(commentSpans(next?.doc ?? schema.node('doc'))).toEqual([{ id: '0', from: 1, to: 6 }]);
    const thread = threadsOf(next?.doc ?? schema.node('doc'))['0'];
    expect(thread).toEqual({
      id: '0',
      author: 'Ada Lovelace',
      initials: 'AL',
      date: '2026-09-29T10:15:30Z',
      text: [''],
      resolved: false,
      replies: [],
    });
    expect(thread && isDraft(thread)).toBe(true);
  });

  it('takes the word at the cursor, and numbers comments on', () => {
    const first = apply(stateAt(9), newComment(ada, now));
    expect(first && commentSpans(first.doc)).toEqual([{ id: '0', from: 7, to: 12 }]);
    const second =
      first &&
      apply(
        first.apply(first.tr.setSelection(TextSelection.create(first.doc, 15))),
        newComment(ada, now),
      );
    expect(second && commentSpans(second.doc).map((span) => span.id)).toEqual(['0', '1']);
    expect(second && commentAt(second)).toBe('1');
  });

  it('refuses a selection of nothing but spaces', () => {
    expect(apply(stateAt(6, 7), newComment(ada, now))).toBeNull();
  });
});

describe('a conversation', () => {
  const started = apply(stateAt(1, 6), newComment(ada, now));
  if (!started) throw new Error('no comment');

  it('is written, replied to, resolved and edited', () => {
    let state = apply(started, editComment('0', paragraphsOf('Check this.\nAnd this. ')));
    state = state && apply(state, replyTo('0', { name: 'Bo', initials: 'B' }, ['Done'], now));
    state = state && apply(state, replyTo('0', ada, ['Thanks'], now));
    state = state && apply(state, resolveComment('0', true));
    state = state && apply(state, editComment('0', ['Thank you'], '0.2'));
    const thread = state && threadsOf(state.doc)['0'];
    expect(thread?.text).toEqual(['Check this.', 'And this.']);
    expect(thread?.resolved).toBe(true);
    expect(thread?.replies.map((reply) => [reply.id, reply.author, reply.text])).toEqual([
      ['0.1', 'Bo', ['Done']],
      ['0.2', 'Ada Lovelace', ['Thank you']],
    ]);
    expect(apply(started, editComment('9', ['x']))).toBeNull();
  });

  it('is deleted with its mark, or loses one reply', () => {
    const replied = apply(started, replyTo('0', ada, ['One'], now));
    const trimmed = replied && apply(replied, deleteComment('0', '0.1'));
    expect(trimmed && threadsOf(trimmed.doc)['0']?.replies).toEqual([]);
    const gone = apply(started, deleteComment('0'));
    expect(gone && threadsOf(gone.doc)).toEqual({});
    expect(gone && commentSpans(gone.doc)).toEqual([]);
    expect(gone?.doc.textContent).toBe('Hello worldSecond');
  });
});

describe('initialsOf', () => {
  it('takes the first letter of each name', () => {
    expect(initialsOf(' ada  lovelace ')).toBe('AL');
    expect(initialsOf('')).toBe('?');
  });
});
