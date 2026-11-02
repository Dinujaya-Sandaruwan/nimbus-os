/** Home's Clipboard group. */
import { ClipboardPaste, Copy, CopyPlus, Paintbrush, Scissors } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { useSelected } from '../../shared/store/hooks';
import {
  copySelected,
  copySlides,
  cutSelected,
  deleteSlides,
  duplicateSelected,
  duplicateSlides,
} from '../../shared/store/ops';
import { useSlides, useSlidesApi } from '../../shared/store/store';

import { pasteFromRibbon, writeSystemClipboard } from './clipboard';
import { armPainter, lookOf } from './painter';

export function ClipboardGroup() {
  const store = useSlidesApi();
  const selected = useSelected();
  const region = useSlides((state) => state.region);
  const onSlides = region === 'panel';
  const can = onSlides || selected.length > 0;
  const [painting, setPainting] = useState(false);
  const stop = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      stop.current?.();
    },
    [],
  );

  return (
    <RibbonGroup label="Clipboard">
      <RibbonButton
        label="Paste"
        size="large"
        icon={<ClipboardPaste size={24} />}
        keys="Mod-v"
        tip="Add what's on the clipboard to the slide."
        onClick={() => {
          void pasteFromRibbon(store);
        }}
      />
      <Rows>
        <RibbonButton
          label="Cut"
          showLabel
          icon={<Scissors size={16} />}
          keys="Mod-x"
          disabled={!can}
          onClick={() => {
            if (onSlides) {
              copySlides(store);
              deleteSlides(store);
            } else writeSystemClipboard(cutSelected(store));
          }}
        />
        <RibbonButton
          label="Copy"
          showLabel
          icon={<Copy size={16} />}
          keys="Mod-c"
          disabled={!can}
          onClick={() => {
            if (onSlides) copySlides(store);
            else writeSystemClipboard(copySelected(store));
          }}
        />
        <RibbonButton
          label="Duplicate"
          showLabel
          icon={<CopyPlus size={16} />}
          keys="Mod-d"
          disabled={!can}
          onClick={() => {
            if (onSlides) duplicateSlides(store);
            else duplicateSelected(store);
          }}
        />
      </Rows>
      <RibbonButton
        label="Format Painter"
        size="large"
        icon={<Paintbrush size={24} />}
        tip="Copy the look of what's selected, then click the shape to give it to."
        pressed={painting}
        disabled={!painting && !lookOf(selected[0])}
        onClick={() => {
          stop.current?.();
          stop.current = null;
          if (painting) {
            setPainting(false);
            return;
          }
          const look = lookOf(selected[0]);
          if (!look) return;
          setPainting(true);
          stop.current = armPainter(store, look, () => {
            stop.current = null;
            setPainting(false);
          });
        }}
      />
    </RibbonGroup>
  );
}
