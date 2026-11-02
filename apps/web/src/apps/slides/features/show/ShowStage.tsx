/** A slide filling its box, with transitions and entrance animations playing on it. */
import { useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';

import type { Deck, SlideElement } from '../../shared/model/types';
import { SlideContent } from '../../shared/render/SlideView';

import { entrance, transitionMoves } from './keyframes';
import { stepOfTargets, type Sequence } from './sequence';
import styles from './SlideShow.module.css';
import type { ShowView } from './useShowPlayer';

export function ShowStage({
  deck,
  index,
  view,
  sequence,
  running,
}: {
  deck: Deck;
  index: number;
  view: ShowView;
  sequence: Sequence;
  running: RefObject<Set<globalThis.Animation>>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const incoming = useRef<HTMLDivElement>(null);
  const outgoing = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [finished, setFinished] = useState(-1);
  const slide = deck.slides[index];
  const old = view.from === null ? undefined : deck.slides[view.from];
  const transition = view.moved ? slide?.transition : undefined;
  const moves = useMemo(
    () => (transition ? transitionMoves(transition.type, transition.dir) : {}),
    [transition],
  );
  const animated = !!(moves.incoming ?? moves.outgoing);
  const showOld = !!old && old !== slide && animated && finished !== view.token;

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setSize({ w: element.clientWidth, h: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const live = running.current;
    const started: globalThis.Animation[] = [];
    const track = (each: globalThis.Animation) => {
      started.push(each);
      live.add(each);
      const done = () => live.delete(each);
      each.addEventListener('finish', done);
      each.addEventListener('cancel', done);
    };
    const seconds = animated ? (transition?.duration ?? 0) : 0;
    const timing = { duration: seconds * 1000, easing: 'ease-in-out', fill: 'backwards' as const };
    if (moves.incoming && incoming.current) track(incoming.current.animate(moves.incoming, timing));
    if (moves.outgoing && outgoing.current) track(outgoing.current.animate(moves.outgoing, timing));
    const moved = [...started];
    if (moved.length) {
      void Promise.allSettled(moved.map((each) => each.finished)).then((results) => {
        if (results.every((result) => result.status === 'fulfilled')) setFinished(view.token);
      });
    }
    const plays =
      view.plays === 'auto'
        ? sequence.auto
        : view.plays === 'step'
          ? (sequence.steps[view.step - 1] ?? [])
          : [];
    const elements: readonly SlideElement[] = slide?.elements ?? [];
    for (const play of plays) {
      const element = incoming.current?.querySelector(`[data-el="${CSS.escape(play.target)}"]`);
      const target = elements.find((each) => each.id === play.target);
      if (!element || !target) continue;
      const { frames, easing } = entrance(
        play.effect,
        play.dir,
        { x: target.x, y: target.y, w: target.w, h: target.h, rot: target.rot ?? 0 },
        deck.size,
      );
      track(
        element.animate(frames, {
          duration: Math.max(1, play.duration * 1000),
          delay: (play.delay + seconds) * 1000,
          easing,
          fill: 'backwards',
        }),
      );
    }
    return () => {
      for (const each of started) each.cancel();
    };
  }, [view, moves, animated, transition, sequence, slide, deck.size, running]);

  const decorate = useMemo(() => {
    const steps = stepOfTargets(sequence);
    return (element: SlideElement) => {
      const step = steps.get(element.id);
      return step !== undefined && step > view.step
        ? { style: { visibility: 'hidden' as const } }
        : undefined;
    };
  }, [sequence, view.step]);

  const scale = Math.min(size.w / deck.size.w, size.h / deck.size.h) || 0;
  const frame = { width: deck.size.w * scale, height: deck.size.h * scale };
  const zoomed = { transform: `scale(${String(scale)})`, transformOrigin: '0 0' };
  return (
    <div ref={box} className={styles.stage}>
      <div className={styles.frame} style={frame}>
        {showOld && (
          <div
            ref={outgoing}
            key={`old-${old.id}`}
            className={styles.layer}
            style={{ zIndex: moves.outgoingOnTop ? 2 : 0 }}
          >
            <div style={zoomed}>
              <SlideContent deck={deck} surface={old} number={deck.slides.indexOf(old) + 1} />
            </div>
          </div>
        )}
        {slide && (
          <div ref={incoming} key={slide.id} className={styles.layer} style={{ zIndex: 1 }}>
            <div style={zoomed}>
              <SlideContent deck={deck} surface={slide} number={index + 1} decorate={decorate} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
