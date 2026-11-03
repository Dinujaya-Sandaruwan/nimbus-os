import type { EditorAction } from '../features/editor/extensions';

import type { MenuBarMenu } from '@/shell/menubar/app-menus';

interface EditMenuContext {
  /** How the note in the active tab is showing, if it's a note. */
  tab: 'read' | 'edit' | null;
  run: (action: EditorAction) => void;
  /** Goes to Edit, which has the Find bar, and opens it there. */
  findFromRead: () => void;
}

/**
 * What the shell's Edit menu has on top of Undo and Copy. A menu or the palette hands focus
 * back as it closes, so what's run waits until that's over rather than losing the keys.
 */
export function editMenu({ tab, run, findFromRead }: EditMenuContext): MenuBarMenu {
  const later = (action: EditorAction) => () => {
    requestAnimationFrame(() => run(action));
  };
  const needsEdit = tab !== 'edit';
  return {
    label: 'Edit',
    entries: [
      {
        label: 'Find in Note',
        shortcut: '⌘F',
        disabled: !tab,
        onSelect: tab === 'edit' ? later('find') : findFromRead,
      },
      { type: 'separator' },
      { label: 'Bold', shortcut: '⌘B', disabled: needsEdit, onSelect: later('bold') },
      { label: 'Italic', shortcut: '⌘I', disabled: needsEdit, onSelect: later('italic') },
      { label: 'Add Link', shortcut: '⌘K', disabled: needsEdit, onSelect: later('link') },
      { label: 'Toggle Checkbox', disabled: needsEdit, onSelect: later('task') },
    ],
  };
}
