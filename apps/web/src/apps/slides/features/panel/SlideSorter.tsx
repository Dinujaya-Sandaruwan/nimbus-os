/** Every slide at once, to put in order. */
import {
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { SlideThumb } from '../../shared/render/SlideView';
import { useSlides, useSlidesApi } from '../../shared/store/store';

import { panelKeyDown } from './keys';
import { slideMenu } from './menu';
import styles from './SlidePanel.module.css';
import { useSlideDrag } from './useSlideDrag';

export function SlideSorter() {
  const store = useSlidesApi();
  const box = useRef<HTMLDivElement>(null);
  const deck = useSlides((state) => state.deck);
  const currentId = useSlides((state) => state.currentId);
  const slideIds = useSlides((state) => state.slideIds);
  const zoom = useSlides((state) => state.zoom);
  const { dropAt, begin } = useSlideDrag(store, box, 'grid');
  const width = Math.round(220 * (zoom === 'fit' ? 1 : Math.max(0.5, Math.min(2.5, zoom * 1.4))));

  const onDown = (event: ReactPointerEvent, id: string) => {
    if (event.button !== 0) return;
    const state = store.getState();
    state.set({ region: 'panel' });
    box.current?.focus({ preventScroll: true });
    if (event.shiftKey) {
      state.setCurrent(id, 'range');
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      state.setCurrent(id, 'add');
      return;
    }
    if (state.slideIds.includes(id) && state.slideIds.length > 1) {
      begin(event, () => store.getState().setCurrent(id));
      return;
    }
    state.setCurrent(id);
    begin(event, () => undefined);
  };

  const onMenu = (event: ReactMouseEvent, id: string) => {
    event.preventDefault();
    const state = store.getState();
    state.set({ region: 'panel' });
    if (!state.slideIds.includes(id)) state.setCurrent(id);
    openContextMenu(event, slideMenu(store));
  };

  return (
    <div
      ref={box}
      className={styles.sorter}
      tabIndex={-1}
      data-panel="true"
      onKeyDown={(event) => {
        if (panelKeyDown(event, store)) event.preventDefault();
      }}
      aria-label="Slide sorter"
    >
      {deck.slides.map((slide, index) => (
        <div
          key={slide.id}
          className={`${styles.card} ${slide.id === currentId ? styles.current : slideIds.includes(slide.id) ? styles.selected : ''}`}
          data-slide-index={index}
          onPointerDown={(event) => onDown(event, slide.id)}
          onDoubleClick={() => store.getState().setView('normal')}
          onContextMenu={(event) => onMenu(event, slide.id)}
        >
          {dropAt === index && <div className={styles.cardDrop} style={{ left: -11 }} />}
          {dropAt === deck.slides.length && index === deck.slides.length - 1 && (
            <div className={styles.cardDrop} style={{ right: -11 }} />
          )}
          <div className={`${styles.thumbWrap} ${slide.hidden ? styles.hiddenThumb : ''}`}>
            <SlideThumb deck={deck} surface={slide} width={width} number={index + 1} />
          </div>
          <div className={`${styles.cardNumber} ${slide.hidden ? styles.hiddenNumber : ''}`}>
            {index + 1}
          </div>
        </div>
      ))}
    </div>
  );
}
