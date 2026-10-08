import { ClipboardPaste, Copy, Loader2, Scissors } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import styles from './Clipboard.module.css';
import { OUTSIDE_CHOICES, PASTE_CHOICES } from './choices';
import { liveClip } from './clip';
import { PASTE_SPECIAL } from './clipboardGrid';
import type { PasteOptions } from './paste';
import { PasteGallery } from './PasteGallery';
import { cutOrCopy, ribbonPaste } from './system';
import { usePending } from './usePending';

/**
 * Home's Paste split button: pastes what Sheets or another app copied,
 * and its arrow drops the ways to paste down, with Paste Special.
 */
export function PasteButton() {
  const store = useSheetsStore();
  const [pending, run] = usePending();
  const paste = (options: PasteOptions = {}) => run(() => ribbonPaste(store, options));
  return (
    <RibbonButton
      label="Paste"
      size="large"
      keys="Mod-v"
      tip="Add content from the clipboard to your sheet."
      icon={pending ? <Loader2 size={26} className={styles.spin} /> : <ClipboardPaste size={26} />}
      onClick={() => paste()}
      split
      panel={(close) => {
        const clip = liveClip();
        const choices = clip ? PASTE_CHOICES : OUTSIDE_CHOICES;
        return (
          <PasteGallery
            choices={clip?.cut ? choices.slice(0, 1) : choices}
            onPick={(choice) => {
              close();
              paste(choice.options);
            }}
            onSpecial={
              clip && !clip.cut
                ? () => {
                    close();
                    store.getState().openDialog(PASTE_SPECIAL);
                  }
                : undefined
            }
          />
        );
      }}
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
