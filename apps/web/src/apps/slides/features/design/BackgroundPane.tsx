/** Format Background: the current slide's fill, or that of the master or layout in Slide Master view. */
import { Check, Section } from '@/components/office/DialogFields';
import { TaskPane } from '@/components/office/TaskPane';
import { useWindow } from '@/shell/window/WindowContext';

import { isSlide } from '../../shared/model/resolve';
import type { Fill } from '../../shared/model/types';
import { surfaceFill } from '../../shared/render/SlideView';
import { currentSurface, useSlides, useSlidesApi } from '../../shared/store/store';
import { FillEditor } from '../../shared/ui/FillEditor';

import styles from './Design.module.css';

function withFill<T extends { bg?: Fill }>(surface: T, bg: Fill | undefined): T {
  const { bg: _gone, ...rest } = surface;
  return (bg ? { ...rest, bg } : rest) as T;
}

export function BackgroundPane({ onClose }: { onClose: () => void }) {
  const store = useSlidesApi();
  const appWindow = useWindow();
  const deck = useSlides((state) => state.deck);
  const surface = useSlides(currentSurface);
  const fill = surfaceFill(deck, surface);
  const slide = isSlide(surface) ? surface : null;

  const set = (bg: Fill | undefined, label = 'Background', coalesce?: string) => {
    store.getState().commit(
      (now) => ({
        ...now,
        slides: now.slides.map((each) => (each.id === surface.id ? withFill(each, bg) : each)),
        layouts: now.layouts.map((each) => (each.id === surface.id ? withFill(each, bg) : each)),
        masters: now.masters.map((each) => (each.id === surface.id && bg ? { ...each, bg } : each)),
      }),
      label,
      coalesce,
    );
  };

  return (
    <TaskPane
      title="Format Background"
      onClose={onClose}
      footer={
        slide ? (
          <div className={styles.foot}>
            <button
              type="button"
              className={styles.button}
              onClick={() => set(undefined, 'Reset Background')}
            >
              Reset
            </button>
            <button
              type="button"
              className={styles.button}
              onClick={() =>
                store.getState().commit(
                  (now) => ({
                    ...now,
                    slides: now.slides.map((each) => withFill(each, fill)),
                  }),
                  'Apply to All',
                )
              }
            >
              Apply to All
            </button>
          </div>
        ) : undefined
      }
    >
      <div className={styles.pane}>
        <Section title="Fill">
          <FillEditor
            fill={fill}
            windowId={appWindow.id}
            allowNone={false}
            onChange={(next) => set(next, 'Background', 'background')}
          />
        </Section>
        {slide && (
          <Check
            label="Hide background graphics"
            checked={slide.showMasterShapes === false}
            onChange={(hide) =>
              store.getState().commit(
                (now) => ({
                  ...now,
                  slides: now.slides.map((each) => {
                    if (each.id !== slide.id) return each;
                    const { showMasterShapes: _gone, ...rest } = each;
                    return hide ? { ...rest, showMasterShapes: false } : rest;
                  }),
                }),
                'Background Graphics',
              )
            }
          />
        )}
      </div>
    </TaskPane>
  );
}
