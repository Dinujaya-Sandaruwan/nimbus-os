import type { Command, EditorState } from 'prosemirror-state';

import type { MenuEntry } from '@/shell/menu/types';

import { clearInstances, instancesLabel, selectInstances, styleInstances } from './instances';

/** The Styles pane's and gallery's Select All and Clear Formatting of a style's instances. */
export function instanceEntries(
  editor: EditorState,
  id: string,
  run: (command: Command, focus?: boolean) => unknown,
): MenuEntry[] {
  const count = styleInstances(editor.doc, id).length;
  return [
    {
      label: instancesLabel(count, 'Select All'),
      disabled: !count,
      onSelect: () => run(selectInstances(id)),
    },
    {
      label: instancesLabel(count, 'Clear Formatting of'),
      disabled: !count,
      onSelect: () => run(clearInstances(id)),
    },
  ];
}
