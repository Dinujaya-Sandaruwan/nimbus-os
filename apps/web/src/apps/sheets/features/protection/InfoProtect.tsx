import { Lock } from 'lucide-react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { structureLocked } from '../../shared/model/protection';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import { PROTECT_SHEET, PROTECT_WORKBOOK, unprotectSheet, unprotectWorkbook } from './commands';
import styles from './InfoProtect.module.css';

/**
 * File › Info's Protect Workbook block: a menu to protect the sheet
 * showing or the workbook's structure, and, as in Excel, which sheets are
 * protected, each with Unprotect, and whether the structure is locked.
 */
export function InfoProtect() {
  const store = useSheetsStore();
  useSheets((state) => state.revision);
  const workbook = useSheets((state) => state.engine.workbook);
  const activeSheet = useSheets((state) => state.activeSheet);
  const locked = workbook.sheets.filter((sheet) => sheet.protection);
  const structure = structureLocked(workbook);
  const sheetOn = locked.some((sheet) => sheet.id === activeSheet);
  const unprotect = (sheetId: number) => {
    store.getState().setActiveSheet(sheetId);
    unprotectSheet(store);
  };

  return (
    <div className={styles.block} data-protected={locked.length > 0 || structure || undefined}>
      <button
        type="button"
        className={styles.button}
        aria-haspopup="menu"
        onClick={(event) =>
          openContextMenu(event, [
            {
              label: 'Protect Current Sheet',
              disabled: sheetOn,
              onSelect: () => store.getState().openDialog(PROTECT_SHEET),
            },
            {
              label: 'Protect Workbook Structure',
              checked: structure,
              onSelect: () =>
                structure
                  ? unprotectWorkbook(store)
                  : store.getState().openDialog(PROTECT_WORKBOOK),
            },
          ])
        }
      >
        <Lock size={26} aria-hidden="true" />
        <span>Protect Workbook</span>
      </button>
      <div>
        <h2 className={styles.title}>Protect Workbook</h2>
        <p className={styles.text}>
          {locked.length > 0
            ? 'One or more sheets in this workbook have been locked to prevent unwanted changes to the data.'
            : 'Control what types of changes people can make to this workbook.'}
        </p>
        {locked.length > 0 && (
          <ul className={styles.sheets} aria-label="Protected sheets">
            {locked.map((sheet) => (
              <li key={sheet.id}>
                <span>{sheet.name}</span>
                <button type="button" className={styles.link} onClick={() => unprotect(sheet.id)}>
                  Unprotect
                </button>
              </li>
            ))}
          </ul>
        )}
        {structure && (
          <p className={styles.text}>
            The workbook’s structure has been locked to prevent unwanted changes, such as moving,
            deleting, or adding sheets.
          </p>
        )}
      </div>
    </div>
  );
}
