import { ClipboardPaste, Copy, Loader2, Scissors } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import styles from './Clipboard.module.css';
import { cutOrCopy, ribbonPaste } from './system';
import { usePending } from './usePending';

/** Home's Paste button, which pastes what Sheets or another app copied. */
export function PasteButton() {
  const store = useSheetsStore();
  const [pending, run] = usePending();
  return (
    <RibbonButton
      label="Paste"
      size="large"
      keys="Mod-v"
      tip="Add content from the clipboard to your sheet."
      icon={pending ? <Loader2 size={26} className={styles.spin} /> : <ClipboardPaste size={26} />}
      onClick={() => run(() => ribbonPaste(store))}
    />
  );
}

/** Home's Cut and Copy, stacked as in Excel. */
export function CutCopyButtons() {
  const store = useSheetsStore();
  return (
    <>
      <RibbonButton
        label="Cut"
        icon={<Scissors size={14} />}
        showLabel
        keys="Mod-x"
        tip="Remove the selection and put it on the clipboard so you can paste it somewhere else."
        onClick={() => cutOrCopy(store, 'cut')}
      />
      <RibbonButton
        label="Copy"
        icon={<Copy size={14} />}
        showLabel
        keys="Mod-c"
        tip="Put a copy of the selection on the clipboard so you can paste it somewhere else."
        onClick={() => cutOrCopy(store, 'copy')}
      />
    </>
  );
}
