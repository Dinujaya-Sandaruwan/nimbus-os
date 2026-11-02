/** A slide size of one's own, in inches. */
import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { SpinField } from '@/components/office/SpinField';

import { useSlides, useSlidesApi } from '../../shared/store/store';

import { resizeDeck } from './deckSize';
import styles from './Design.module.css';

const inches = (value: number) => `${value.toFixed(2)}"`;
const parse = (text: string) => {
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value : null;
};

export function SlideSizeDialog({ onClose }: { onClose: () => void }) {
  const store = useSlidesApi();
  const size = useSlides((state) => state.deck.size);
  const [w, setW] = useState(size.w / 72);
  const [h, setH] = useState(size.h / 72);
  return (
    <Dialog
      title="Slide Size"
      width={280}
      onCancel={onClose}
      onOk={() => {
        store.getState().commit((deck) => resizeDeck(deck, { w: w * 72, h: h * 72 }), 'Slide Size');
        onClose();
      }}
    >
      <div className={styles.fields}>
        <SpinField
          label="Width"
          value={w}
          format={inches}
          parse={parse}
          step={0.1}
          min={1}
          max={56}
          onChange={setW}
        />
        <SpinField
          label="Height"
          value={h}
          format={inches}
          parse={parse}
          step={0.1}
          min={1}
          max={56}
          onChange={setH}
        />
      </div>
    </Dialog>
  );
}
