import type { Command, EditorState } from 'prosemirror-state';

import type { MenuEntry } from '@/shell/menu/types';

import { keyLabel } from '../../shared/editor/keys';

import { newComment } from './comments';
import { COMMENT_KEY, currentAuthor, insertComment } from './plugin';

/** New Comment on the document's right-click menu; comments are on the body alone. */
export function commentMenu(
  state: EditorState,
  inStory: boolean,
  run: (command: Command) => void,
): MenuEntry[] {
  return [
    {
      label: 'New Comment',
      shortcut: keyLabel(COMMENT_KEY),
      disabled: inStory || !newComment(currentAuthor())(state),
      onSelect: () => run(insertComment),
    },
  ];
}
