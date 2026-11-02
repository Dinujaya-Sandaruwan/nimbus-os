/** Slide Master view's panel: each master and the layouts under it. */
import { SlideThumb } from '../../shared/render/SlideView';
import { currentSurface, useSlides, useSlidesApi } from '../../shared/store/store';

import styles from './Master.module.css';

const WIDTH = 146;
const SMALL = 118;

export function MasterPanel() {
  const store = useSlidesApi();
  const deck = useSlides((state) => state.deck);
  const currentId = useSlides((state) => currentSurface(state).id);
  const pick = (id: string) => store.getState().setMasterSurface(id);
  return (
    <div className={styles.panel} role="listbox" aria-label="Masters and layouts">
      {deck.masters.map((master) => (
        <div key={master.id} className={styles.master}>
          <button
            type="button"
            className={styles.thumb}
            role="option"
            aria-selected={currentId === master.id}
            aria-label={`${master.name} Slide Master`}
            title={`${master.name} Slide Master`}
            onClick={() => pick(master.id)}
          >
            <SlideThumb deck={deck} surface={master} width={WIDTH} />
          </button>
          {deck.layouts
            .filter((layout) => layout.masterId === master.id)
            .map((layout) => (
              <button
                key={layout.id}
                type="button"
                className={styles.thumb}
                data-layout="true"
                role="option"
                aria-selected={currentId === layout.id}
                aria-label={layout.name}
                title={layout.name}
                onClick={() => pick(layout.id)}
              >
                <SlideThumb deck={deck} surface={layout} width={SMALL} />
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}
