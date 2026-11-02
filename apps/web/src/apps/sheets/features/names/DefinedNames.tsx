import { Tag, Tags, TextCursorInput } from 'lucide-react';

import { Rows } from '@/components/office/RibbonGroup';
import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { insertInFormula, pastableNames, PASTE_NAME } from '../../shared/store/formulaInsert';
import { useSheetsStore, type SheetsStore } from '../../shared/store/store';

import { CREATE_NAMES, NAME_MANAGER, NEW_NAME } from './nameDialogs';

/** Use in Formula's menu: the names in scope, then Paste Names. */
function inFormulaMenu(store: SheetsStore): MenuEntry[] {
  const state = store.getState();
  const names = pastableNames(state.engine.workbook, state.edit?.sheetId ?? state.activeSheet);
  return [
    ...names.map((name) => ({ label: name, onSelect: () => insertInFormula(store, name) })),
    ...(names.length ? [{ type: 'separator' } as const] : []),
    {
      label: 'Paste Names...',
      disabled: names.length === 0,
      onSelect: () => store.getState().openDialog(PASTE_NAME),
    },
  ];
}

/**
 * The Formulas tab's Defined Names group: Name Manager, Define Name, Use
 * in Formula and Create from Selection.
 */
export function DefinedNames() {
  const store = useSheetsStore();
  const open = (name: string) => store.getState().openDialog(name);
  return (
    <>
      <RibbonButton
        label="Name Manager"
        icon={<Tags size={22} />}
        size="large"
        showLabel
        keys="Ctrl-F3"
        tip="Create, edit, delete and find all the names used in the workbook."
        onClick={() => open(NAME_MANAGER)}
      />
      <Rows>
        <RibbonButton
          label="Define Name"
          icon={<Tag size={14} />}
          showLabel
          split
          tip="Name cells so that you can refer to them in formulas by that name."
          onClick={() => open(NEW_NAME)}
          menu={() => [
            { label: 'Define Name...', onSelect: () => open(NEW_NAME) },
            { label: 'Apply Names...', disabled: true },
          ]}
        />
        <RibbonButton
          label="Use in Formula"
          icon={<TextCursorInput size={14} />}
          showLabel
          tip="Choose a name used in this workbook and insert it into the current formula."
          menu={() => inFormulaMenu(store)}
        />
        <RibbonButton
          label="Create from Selection"
          icon={<Tags size={14} />}
          showLabel
          keys="Ctrl-Shift-F3"
          tip="Automatically generate names from the selected cells."
          onClick={() => open(CREATE_NAMES)}
        />
      </Rows>
    </>
  );
}
