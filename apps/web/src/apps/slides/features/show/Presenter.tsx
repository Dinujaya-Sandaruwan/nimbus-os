/** The presenter's own view: the slide, what's next, the notes and the clock. */
import {
  ChevronLeft,
  ChevronRight,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';

import type { Deck, Slide } from '../../shared/model/types';
import { SlideThumb } from '../../shared/render/SlideView';

import type { Sequence } from './sequence';
import { ShowStage } from './ShowStage';
import styles from './SlideShow.module.css';
import type { ShowView } from './useShowPlayer';

export const clockText = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const rest = whole % 60;
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(hours)}:${two(minutes)}:${two(rest)}`;
};

function useTimer() {
  const [seconds, setSeconds] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [paused]);
  return {
    seconds,
    paused,
    toggle: () => setPaused((value) => !value),
    reset: () => setSeconds(0),
  };
}

function useWidth(element: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const target = element.current;
    if (!target) return;
    const measure = () => setWidth(target.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    return () => observer.disconnect();
  }, [element]);
  return width;
}

export function Presenter({
  deck,
  index,
  view,
  sequence,
  running,
  order,
  stepCount,
  nextSlide,
  onNext,
  onPrevious,
  onEnd,
  onAudience,
}: {
  deck: Deck;
  index: number;
  view: ShowView;
  sequence: Sequence;
  running: RefObject<Set<globalThis.Animation>>;
  order: number[];
  stepCount: number;
  nextSlide: Slide | undefined;
  onNext: () => void;
  onPrevious: () => void;
  onEnd: () => void;
  onAudience: () => void;
}) {
  const timer = useTimer();
  const [notesSize, setNotesSize] = useState(18);
  const nextColumn = useRef<HTMLDivElement>(null);
  const width = useWidth(nextColumn);
  const slide = deck.slides[index];
  const left = stepCount - view.step;
  return (
    <div className={styles.presenter}>
      <header className={styles.presenterBar}>
        <span className={styles.clock} aria-label="Time presenting">
          {clockText(timer.seconds)}
        </span>
        <button
          type="button"
          className={styles.barButton}
          aria-label={timer.paused ? 'Carry on timing' : 'Pause the timer'}
          title={timer.paused ? 'Carry on timing' : 'Pause the timer'}
          onClick={timer.toggle}
        >
          {timer.paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        <button
          type="button"
          className={styles.barButton}
          aria-label="Reset the timer"
          title="Reset the timer"
          onClick={timer.reset}
        >
          <RotateCcw size={16} />
        </button>
        <span className={styles.spacer} />
        <button type="button" className={styles.barText} onClick={onAudience}>
          <Monitor size={16} />
          Audience view
        </button>
        <button type="button" className={styles.barText} onClick={onEnd}>
          <X size={16} />
          End Show
        </button>
      </header>
      <div className={styles.presenterBody}>
        <div className={styles.presenterMain}>
          <button type="button" className={styles.current} aria-label="Next" onClick={onNext}>
            {view.ended ? (
              <span className={styles.endMessage}>End of slide show, click to exit.</span>
            ) : (
              <ShowStage
                deck={deck}
                index={index}
                view={view}
                sequence={sequence}
                running={running}
              />
            )}
          </button>
          <div className={styles.presenterNav}>
            <button
              type="button"
              className={styles.barButton}
              aria-label="Previous"
              onClick={onPrevious}
            >
              <ChevronLeft size={20} />
            </button>
            <span>
              Slide {view.at + 1} of {order.length}
              {left > 0 ? `, ${String(left)} more ${left === 1 ? 'click' : 'clicks'} here` : ''}
            </span>
            <button type="button" className={styles.barButton} aria-label="Next" onClick={onNext}>
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
        <div ref={nextColumn} className={styles.presenterSide}>
          <h2 className={styles.sideHeading}>Next slide</h2>
          {nextSlide && width > 0 ? (
            <SlideThumb
              deck={deck}
              surface={nextSlide}
              width={width}
              number={deck.slides.indexOf(nextSlide) + 1}
            />
          ) : (
            <p className={styles.sideEmpty}>{nextSlide ? '' : 'End of the show'}</p>
          )}
          <div className={styles.notesHead}>
            <h2 className={styles.sideHeading}>Notes</h2>
            <span className={styles.spacer} />
            <button
              type="button"
              className={styles.barButton}
              aria-label="Smaller notes"
              title="Smaller notes"
              onClick={() => setNotesSize((size) => Math.max(10, size - 2))}
            >
              <ZoomOut size={16} />
            </button>
            <button
              type="button"
              className={styles.barButton}
              aria-label="Larger notes"
              title="Larger notes"
              onClick={() => setNotesSize((size) => Math.min(48, size + 2))}
            >
              <ZoomIn size={16} />
            </button>
          </div>
          <div className={styles.notes} style={{ fontSize: notesSize }}>
            {slide?.notes?.trim() ? slide.notes : <em>No notes on this slide.</em>}
          </div>
        </div>
      </div>
    </div>
  );
}
