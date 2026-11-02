/** Insert › Header & Footer: the date, footer and number along each slide's foot. */
import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check } from '@/components/office/DialogFields';

import { useSlidesApi } from '../../shared/store/store';

import { applyFooters, footersOf } from './footers';
import styles from './Insert.module.css';

const today = () => new Date().toLocaleDateString(undefined, { dateStyle: 'long' });

export function FootersDialog({ onClose }: { onClose: () => void }) {
  const store = useSlidesApi();
  const [start] = useState(() => {
    const { deck, currentId } = store.getState();
    return footersOf(deck.slides.find((slide) => slide.id === currentId));
  });
  const [useDate, setUseDate] = useState(start.date !== null);
  const [date, setDate] = useState(start.date ?? today());
  const [number, setNumber] = useState(start.number);
  const [useFooter, setUseFooter] = useState(start.footer !== null);
  const [footer, setFooter] = useState(start.footer ?? '');
  const [skipTitle, setSkipTitle] = useState(false);

  const apply = (all: boolean) => {
    const state = store.getState();
    const ids = new Set(all ? state.deck.slides.map((slide) => slide.id) : state.slideIds);
    state.commit(
      (deck) =>
        applyFooters(deck, ids, {
          date: useDate && date.trim() ? date : null,
          footer: useFooter && footer.trim() ? footer : null,
          number,
          skipTitle,
        }),
      'Header & Footer',
    );
    onClose();
  };

  return (
    <Dialog
      title="Header & Footer"
      width={400}
      onOk={() => apply(false)}
      onCancel={onClose}
      buttons={
        <>
          <DialogButton onClick={() => apply(false)}>Apply</DialogButton>
          <DialogButton primary onClick={() => apply(true)}>
            Apply to All
          </DialogButton>
          <DialogButton onClick={onClose}>Cancel</DialogButton>
        </>
      }
    >
      <div className={styles.footers}>
        <Check label="Date" checked={useDate} onChange={setUseDate} />
        <input
          className={styles.footerInput}
          aria-label="Date"
          disabled={!useDate}
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <Check label="Slide number" checked={number} onChange={setNumber} />
        <Check label="Footer" checked={useFooter} onChange={setUseFooter} />
        <input
          className={styles.footerInput}
          aria-label="Footer"
          disabled={!useFooter}
          value={footer}
          onChange={(event) => setFooter(event.target.value)}
        />
        <Check label="Don’t show on title slides" checked={skipTitle} onChange={setSkipTitle} />
      </div>
    </Dialog>
  );
}
