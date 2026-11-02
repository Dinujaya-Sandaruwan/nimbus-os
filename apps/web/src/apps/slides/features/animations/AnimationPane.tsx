/** Everything animated on this slide, in the order it plays. */
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';

import { TaskPane } from '@/components/office/TaskPane';

import { findElement } from '../../shared/model/tree';
import type { Slide } from '../../shared/model/types';
import { useSlides, useSlidesApi } from '../../shared/store/store';

import { moveAnimation, removeAnimation } from './animationOps';
import styles from './AnimationPane.module.css';

const LABELS: Record<string, string> = {
  appear: 'Appear',
  fade: 'Fade',
  flyIn: 'Fly In',
  floatIn: 'Float In',
  wipe: 'Wipe',
  zoom: 'Zoom',
  bounce: 'Bounce',
  split: 'Split',
};

export function AnimationPane({ onClose }: { onClose: () => void }) {
  const store = useSlidesApi();
  const slide = useSlides((state) => state.deck.slides.find((each) => each.id === state.currentId));
  const selection = useSlides((state) => state.selection);
  const list = slide?.animations ?? [];
  const change = (update: (slide: Slide) => Slide, label: string) => {
    const id = slide?.id;
    store.getState().commit(
      (deck) => ({
        ...deck,
        slides: deck.slides.map((each) => (each.id === id ? update(each) : each)),
      }),
      label,
    );
  };
  const clicks = list.reduce<number[]>((numbers, animation) => {
    const before = numbers[numbers.length - 1] ?? 0;
    numbers.push(animation.trigger === 'click' ? before + 1 : before);
    return numbers;
  }, []);
  return (
    <TaskPane title="Animation Pane" onClose={onClose}>
      {list.length === 0 && (
        <p className={styles.empty}>
          Nothing's animated on this slide yet. Select something, then pick an effect on the
          Animations tab.
        </p>
      )}
      <ol className={styles.list}>
        {list.map((animation, index) => {
          const element = slide ? findElement(slide.elements, animation.target) : undefined;
          return (
            <li
              key={animation.id}
              className={styles.row}
              data-selected={selection.includes(animation.target) || undefined}
            >
              <button
                type="button"
                className={styles.name}
                onClick={() => store.getState().select([animation.target])}
              >
                <span className={styles.number}>
                  {animation.trigger === 'click' ? clicks[index] : ''}
                </span>
                <span className={styles.text}>
                  <strong>{element?.name ?? 'Missing item'}</strong>
                  <small>
                    {LABELS[animation.effect]}
                    {animation.trigger === 'with' ? ', with previous' : ''}
                    {animation.trigger === 'after' ? ', after previous' : ''}
                  </small>
                </span>
              </button>
              <button
                type="button"
                className={styles.icon}
                aria-label="Move earlier"
                title="Move earlier"
                disabled={index === 0}
                onClick={() =>
                  change((each) => moveAnimation(each, animation.id, -1), 'Move Earlier')
                }
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className={styles.icon}
                aria-label="Move later"
                title="Move later"
                disabled={index === list.length - 1}
                onClick={() => change((each) => moveAnimation(each, animation.id, 1), 'Move Later')}
              >
                <ArrowDown size={14} />
              </button>
              <button
                type="button"
                className={styles.icon}
                aria-label="Remove animation"
                title="Remove animation"
                onClick={() =>
                  change((each) => removeAnimation(each, animation.id), 'No Animation')
                }
              >
                <Trash2 size={14} />
              </button>
            </li>
          );
        })}
      </ol>
    </TaskPane>
  );
}
