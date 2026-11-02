/** The strip of thumbnails beside the canvas. */
import { EyeOff, Star } from 'lucide-react';
import {
  useEffect,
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

const WIDTH = 146;

export function SlidePanel() {
  const store = useSlidesApi();
  const list = useRef<HTMLDivElement>(null);
  const deck = useSlides((state) => state.deck);
  const currentId = useSlides((state) => state.currentId);
  const slideIds = useSlides((state) => state.slideIds);
  const { dropAt, begin } = useSlideDrag(store, list, 'list');

  // The current slide stays in sight.
  useEffect(() => {
    list.current
      ?.querySelector(`[data-slide-id="${currentId}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [currentId]);

  const onDown = (event: ReactPointerEvent, id: string) => {
    if (event.button !== 0) return;
    const state = store.getState();
    state.set({ region: 'panel' });
    list.current?.parentElement?.focus({ preventScroll: true });
    if (event.shiftKey) {
      state.setCurrent(id, 'range');
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      state.setCurrent(id, 'add');
      return;
    }
    // A press on one of several selected keeps them all, ready to drag together.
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
      className={styles.panel}
      tabIndex={-1}
      data-panel="true"
      onKeyDown={(event) => {
        if (panelKeyDown(event, store)) event.preventDefault();
      }}
      aria-label="Slides"
    >
      <div ref={list} className={styles.list}>
        {deck.slides.map((slide, index) => (
          <div
            key={slide.id}
            className={`${styles.item} ${slide.id === currentId ? styles.current : slideIds.includes(slide.id) ? styles.selected : ''}`}
            data-slide-index={index}
            data-slide-id={slide.id}
          >
            {dropAt === index && <div className={`${styles.drop} ${styles.dropBefore}`} />}
            {dropAt === deck.slides.length && index === deck.slides.length - 1 && (
              <div className={`${styles.drop} ${styles.dropAfter}`} />
            )}
            <div className={`${styles.number} ${slide.hidden ? styles.hiddenNumber : ''}`}>
              {index + 1}
              {(!!slide.transition || !!slide.animations?.length) && (
                <Star
                  size={10}
                  className={styles.moves}
                  aria-label="Has a transition or animations"
                />
              )}
            </div>
            <div
              className={`${styles.thumbWrap} ${slide.hidden ? styles.hiddenThumb : ''}`}
              onPointerDown={(event) => onDown(event, slide.id)}
              onContextMenu={(event) => onMenu(event, slide.id)}
            >
              <SlideThumb deck={deck} surface={slide} width={WIDTH} number={index + 1} />
              {slide.hidden && (
                <div className={styles.mini} title="Hidden in the slide show">
                  <EyeOff size={9} />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
