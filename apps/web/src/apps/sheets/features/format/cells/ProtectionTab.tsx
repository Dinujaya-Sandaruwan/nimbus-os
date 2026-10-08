import { Check } from '@/components/office/DialogFields';

import styles from './FormatCells.module.css';
import type { TabProps } from './formatCells';

/** Format Cells ▸ Protection: whether cells can be changed, and formulas seen, once the sheet is protected. */
export function ProtectionTab({ style, mixed, change }: TabProps) {
  return (
    <div className={styles.stack}>
      <Check
        label="Locked"
        checked={mixed('locked') ? undefined : style.locked}
        onChange={(locked) => change({ locked })}
      />
      <Check
        label="Hidden"
        checked={mixed('hidden') ? undefined : style.hidden}
        onChange={(hidden) => change({ hidden })}
      />
      <p className={styles.note}>
        Locking cells or hiding formulas has no effect until you protect the worksheet (Review tab,
        Protect group, Protect Sheet button).
      </p>
    </div>
  );
}
