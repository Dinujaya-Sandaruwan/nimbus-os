import type { Command, EditorState } from 'prosemirror-state';
import {
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  deleteColumn,
  deleteRow,
  deleteTable,
  isInTable,
  mergeCells,
  splitCell,
} from 'prosemirror-tables';

import type { MenuAction, MenuEntry } from '@/shell/menu/types';

import { openDialog } from '../../shared/editor/store';

import { selectPart } from './tableCommands';
import { TABLE_PROPERTIES_DIALOG } from './TablePropertiesDialog';

/**
 * A table's commands on the document's right-click menu, as Word has
 * them: Insert and Delete for rows and columns, then Merge and Split for
 * the cells. None outside a table.
 */
export function tableMenu(state: EditorState, run: (command: Command) => void): MenuEntry[] {
  if (!isInTable(state)) return [];
  const item = (label: string, command: Command): MenuAction => ({
    label,
    disabled: !command(state),
    onSelect: () => run(command),
  });
  return [
    {
      label: 'Insert',
      submenu: [
        item('Insert Columns to the Left', addColumnBefore),
        item('Insert Columns to the Right', addColumnAfter),
        item('Insert Rows Above', addRowBefore),
        item('Insert Rows Below', addRowAfter),
      ],
    },
    {
      label: 'Delete',
      submenu: [
        item('Delete Columns', deleteColumn),
        item('Delete Rows', deleteRow),
        item('Delete Table', deleteTable),
      ],
    },
    item('Merge Cells', mergeCells),
    item('Split Cells', splitCell),
    { type: 'separator' },
    {
      label: 'Select',
      submenu: [
        item('Select Cell', selectPart('cell')),
        item('Select Column', selectPart('column')),
        item('Select Row', selectPart('row')),
        item('Select Table', selectPart('table')),
      ],
    },
    {
      label: 'Table Properties…',
      onSelect: () => run(openDialog(TABLE_PROPERTIES_DIALOG)),
    },
  ];
}
