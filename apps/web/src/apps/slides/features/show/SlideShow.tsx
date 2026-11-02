/** The show itself, over the whole screen; or a preview, over the canvas. */
import { ChevronLeft, ChevronRight, MonitorSpeaker, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';

import { useSlides, useSlidesApi, type ShowState } from '../../shared/store/store';

import { Presenter } from './Presenter';
import { ShowStage } from './ShowStage';
import styles from './SlideShow.module.css';
import { useShowPlayer } from './useShowPlayer';

const LINK = /^(https?:|mailto:)/i;

function useCloseShow() {
  const store = useSlidesApi();
  return useCallback(
    (lastIndex?: number) => {
      const state = store.getState();
      const id = lastIndex === undefined ? undefined : state.deck.slides[lastIndex]?.id;
      state.set({ show: null });
      if (id) state.setCurrent(id);
    },
    [store],
  );
}

function FullShow({ show }: { show: ShowState }) {
  const deck = useSlides((state) => state.deck);
  const close = useCloseShow();
  const root = useRef<HTMLDivElement>(null);
  const [presenter, setPresenter] = useState(show.presenter);
  const [cover, setCover] = useState<'black' | 'white' | null>(null);
  const [idle, setIdle] = useState(false);
  const typed = useRef('');
  const lastIndex = useRef(show.from);
  const player = useShowPlayer(deck, show.from, () => close(lastIndex.current));
  const { next, previous, goTo, view, index, order, sequence, running, stepCount } = player;

  useEffect(() => {
    lastIndex.current = index;
  }, [index]);

  // Full screen, when the browser lets us; a page-filling overlay otherwise.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    element.focus();
    element.requestFullscreen().catch(() => undefined);
    const left = () => {
      if (!document.fullscreenElement) close(lastIndex.current);
    };
    document.addEventListener('fullscreenchange', left);
    return () => {
      document.removeEventListener('fullscreenchange', left);
      if (document.fullscreenElement === element)
        void document.exitFullscreen().catch(() => undefined);
      previousFocus?.focus({ preventScroll: true });
    };
  }, [close]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      event.preventDefault();
      const { key } = event;
      if (/^\d$/.test(key)) {
        typed.current += key;
        return;
      }
      if (key === 'Enter' && typed.current) {
        goTo(Number.parseInt(typed.current, 10) - 1);
        typed.current = '';
        return;
      }
      typed.current = '';
      if (cover) {
        setCover(null);
        if (key !== 'Escape') return;
      }
      if (['ArrowRight', 'ArrowDown', ' ', 'Enter', 'PageDown', 'n', 'N'].includes(key)) next();
      else if (['ArrowLeft', 'ArrowUp', 'Backspace', 'PageUp', 'p', 'P'].includes(key)) previous();
      else if (key === 'Home') goTo(0);
      else if (key === 'End') goTo(order.length - 1);
      else if (key === 'b' || key === 'B' || key === '.') setCover('black');
      else if (key === 'w' || key === 'W' || key === ',') setCover('white');
      else if (key === 'Escape') close(lastIndex.current);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [next, previous, goTo, order.length, cover, close]);

  // The pointer and buttons fade away when left alone.
  useEffect(() => {
    if (idle) return;
    const timer = window.setTimeout(() => setIdle(true), 2500);
    return () => window.clearTimeout(timer);
  }, [idle]);

  const nextSlide = deck.slides[order[view.at + 1] ?? -1];
  const onClick = (event: MouseEvent) => {
    const link = (event.target as HTMLElement).closest('[data-link]')?.getAttribute('data-link');
    if (link && LINK.test(link)) {
      window.open(link, '_blank', 'noopener');
      return;
    }
    if (cover) {
      setCover(null);
      return;
    }
    if (player.slide?.transition?.advanceClick !== false || view.ended) next();
  };

  return createPortal(
    <div
      ref={root}
      className={styles.show}
      data-idle={idle && !presenter ? 'true' : undefined}
      tabIndex={-1}
      role="presentation"
      onMouseMove={() => setIdle(false)}
      onPointerDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        previous();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {presenter ? (
        <Presenter
          deck={deck}
          index={index}
          view={view}
          sequence={sequence}
          running={running}
          order={order}
          stepCount={stepCount}
          nextSlide={nextSlide}
          onNext={next}
          onPrevious={previous}
          onEnd={() => close(lastIndex.current)}
          onAudience={() => setPresenter(false)}
        />
      ) : (
        <>
          <div
            className={styles.audience}
            onClick={(event) => {
              event.stopPropagation();
              onClick(event);
            }}
            onWheel={(event) => {
              if (running.current.size) return;
              if (event.deltaY > 0) next();
              else if (event.deltaY < 0) previous();
            }}
            role="presentation"
          >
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
          </div>
          <div className={styles.controls}>
            <button type="button" aria-label="Previous" title="Previous" onClick={previous}>
              <ChevronLeft size={18} />
            </button>
            <span>
              {view.at + 1} / {order.length}
            </span>
            <button type="button" aria-label="Next" title="Next" onClick={next}>
              <ChevronRight size={18} />
            </button>
            <button
              type="button"
              aria-label="Presenter view"
              title="Presenter view"
              onClick={() => setPresenter(true)}
            >
              <MonitorSpeaker size={18} />
            </button>
            <button
              type="button"
              aria-label="End show"
              title="End show"
              onClick={() => close(lastIndex.current)}
            >
              <X size={18} />
            </button>
          </div>
          {cover && (
            <div
              className={styles.cover}
              style={{ background: cover === 'black' ? '#000' : '#fff' }}
              onClick={() => setCover(null)}
              role="presentation"
            />
          )}
        </>
      )}
    </div>,
    document.body,
  );
}

/** A slide's transition and animations, played over the canvas, which then comes back. */
function Preview({ show }: { show: ShowState }) {
  const deck = useSlides((state) => state.deck);
  const close = useCloseShow();
  const { index, view, sequence, running } = useShowPlayer(deck, show.from, () => close(), true);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
  return (
    <div className={styles.preview} onClick={() => close()} role="presentation">
      <ShowStage deck={deck} index={index} view={view} sequence={sequence} running={running} />
    </div>
  );
}

export function SlideShow({ place }: { place: 'full' | 'preview' }) {
  const show = useSlides((state) => state.show);
  if (!show || !!show.preview !== (place === 'preview')) return null;
  return show.preview ? <Preview show={show} /> : <FullShow show={show} />;
}
