/** The speaker notes under the canvas. */
import { useSlides, useSlidesApi } from '../../shared/store/store';

import styles from './NotesPane.module.css';

export function NotesPane() {
  const store = useSlidesApi();
  const slide = useSlides((state) => state.deck.slides.find((each) => each.id === state.currentId));
  if (!slide) return null;
  return (
    <div className={styles.notes}>
      <textarea
        key={slide.id}
        className={styles.field}
        aria-label="Speaker notes"
        placeholder="Click to add notes"
        value={slide.notes ?? ''}
        onChange={(event) => {
          const notes = event.target.value;
          store.getState().commit(
            (deck) => ({
              ...deck,
              slides: deck.slides.map((each) => (each.id === slide.id ? { ...each, notes } : each)),
            }),
            'Notes',
            `notes:${slide.id}`,
          );
        }}
      />
    </div>
  );
}
