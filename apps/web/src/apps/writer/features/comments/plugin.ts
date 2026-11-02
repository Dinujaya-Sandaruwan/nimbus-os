import { keymap } from 'prosemirror-keymap';
import { Plugin, PluginKey, type Command, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

import { useSessionStore } from '@/stores/session';

import { withCtrl } from '../../shared/editor/keys';
import { showPane } from '../../shared/editor/store';
import { schema } from '../../shared/model/schema';

import {
  commentAt,
  COMMENTS_PANE,
  initialsOf,
  newComment,
  threadsOf,
  type Author,
} from './comments';

import './comments.css';

/** Inserts a comment. */
export const COMMENT_KEY = 'Mod-Alt-m';

/** Whoever is signed in to Nimbus writes the comments. */
export function currentAuthor(): Author {
  const name = useSessionStore.getState().displayName;
  return { name, initials: initialsOf(name) };
}

/** Comments on the selection and shows it in the Comments pane to be written. */
export const insertComment: Command = (state, dispatch, view) => {
  if (!newComment(currentAuthor())(state, dispatch)) return false;
  if (dispatch && view) showPane(COMMENTS_PANE)(view.state, view.dispatch);
  return true;
};

export function commentKeymap(): Plugin {
  return keymap(withCtrl({ [COMMENT_KEY]: insertComment }));
}

const commentsKey = new PluginKey<DecorationSet>('writerComments');

/**
 * The comment the cursor is in stands out from the rest, and a resolved
 * comment no longer colours its text, as in Word.
 */
function paint(state: EditorState): DecorationSet {
  const threads = threadsOf(state.doc);
  const active = commentAt(state);
  const decorations: Decoration[] = [];
  state.doc.descendants((node, pos) => {
    for (const mark of node.marks) {
      if (mark.type !== schema.marks.comment) continue;
      const id = String(mark.attrs.id);
      if (threads[id]?.resolved) continue;
      const cls = id === active ? 'w-comment-open w-comment-active' : 'w-comment-open';
      decorations.push(Decoration.inline(pos, pos + node.nodeSize, { class: cls }));
    }
  });
  return DecorationSet.create(state.doc, decorations);
}

export function commentsPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: commentsKey,
    state: {
      init: (_config, state) => paint(state),
      apply: (tr, value, _old, state) => (tr.docChanged || tr.selectionSet ? paint(state) : value),
    },
    props: {
      decorations: (state) => commentsKey.getState(state),
    },
  });
}
