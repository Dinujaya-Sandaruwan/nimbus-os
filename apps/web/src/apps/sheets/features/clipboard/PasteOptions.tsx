import { ChevronDown, ClipboardPaste } from 'lucide-react';
import { useCallback, useState } from 'react';

import { Popover } from '@/components/office/Popover';

import type { GridGeometry } from '../../shared/grid/contracts';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import { repaste, useLastPaste } from './clip';
import styles from './Clipboard.module.css';
import { choiceOf, OUTSIDE_CHOICES, PASTE_CHOICES } from './choices';
import { PasteGallery } from './PasteGallery';

/**
 * The Paste Options button by what was just pasted, which pastes it again
 * another way: values only, formatting only, transposed... It goes once
 * anything else changes, as Excel's does.
 */
export function PasteOptions({ geometry }: { geometry: GridGeometry }) {
  const store = useSheetsStore();
  const last = useLastPaste(store);
  const activeSheet = useSheets((state) => state.activeSheet);
  const editing = useSheets((state) => state.edit !== null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  if (last?.sheetId !== activeSheet || editing) return null;
  const rect = geometry.rect(last.area);
  const left = rect.left + rect.width + 2;
  const top = rect.top + rect.height + 2;
  if (left > geometry.cells.left + geometry.cells.width) return null;
  if (top > geometry.cells.top + geometry.cells.height) return null;
  const choices = last.fromSheets ? PASTE_CHOICES : OUTSIDE_CHOICES;
  return (
    <>
      <button
        type="button"
        className={styles.optionsButton}
        style={{ left, top }}
        aria-label="Paste Options"
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        title="Paste Options (Ctrl)"
        onPointerDown={(event) => event.stopPropagation()}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          const button = event.currentTarget;
          setAnchor((current) => (current ? null : button));
        }}
      >
        <ClipboardPaste size={13} />
        <ChevronDown size={9} />
      </button>
      {anchor && (
        <Popover anchor={anchor} onClose={close} label="Paste Options">
          <PasteGallery
            choices={choices}
            current={choiceOf(choices, last.options)?.id}
            onPick={(choice) => {
              close();
              repaste(store, last, choice.options);
              store.getState().focus();
            }}
          />
        </Popover>
      )}
    </>
  );
}
