/** Where a show has got to, and what moves it on. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Deck } from '../../shared/model/types';

import { lengthOf, playOrder, sequenceOf } from './sequence';

export interface ShowView {
  /** Index into the play order. */
  at: number;
  /** How many clicks' worth of this slide have been played. */
  step: number;
  /** New for every change, so the stage knows when to play something. */
  token: number;
  /** The slide being left, by index into the deck, while a transition runs. */
  from: number | null;
  /** Whether the transition plays: only going forward. */
  moved: boolean;
  plays: 'auto' | 'step' | 'none';
  ended: boolean;
}

export function useShowPlayer(deck: Deck, start: number, onClose: () => void, preview = false) {
  const order = useMemo(() => playOrder(deck, start), [deck, start]);
  const sequences = useMemo(
    () => deck.slides.map((slide) => sequenceOf(slide.animations)),
    [deck.slides],
  );
  const [view, setView] = useState<ShowView>(() => ({
    at: Math.max(0, order.indexOf(start)),
    step: 0,
    token: 0,
    from: preview ? Math.max(0, start - 1) : null,
    moved: true,
    plays: 'auto',
    ended: false,
  }));
  const running = useRef(new Set<globalThis.Animation>());

  const index = order[view.at] ?? 0;
  const slide = deck.slides[index];
  const sequence = useMemo(() => sequences[index] ?? { auto: [], steps: [] }, [sequences, index]);
  const stepCount = sequence.steps.length;

  const goTo = useCallback(
    (at: number) => {
      setView((current) => ({
        at: Math.max(0, Math.min(order.length - 1, at)),
        step: 0,
        token: current.token + 1,
        from: null,
        moved: false,
        plays: 'auto',
        ended: false,
      }));
    },
    [order.length],
  );

  const next = useCallback(() => {
    if (running.current.size) {
      // A click during a move finishes it, and that's all it does.
      for (const each of [...running.current]) each.finish();
      return;
    }
    if (view.ended) {
      onClose();
      return;
    }
    if (view.step < stepCount) {
      setView({
        ...view,
        step: view.step + 1,
        token: view.token + 1,
        from: null,
        moved: false,
        plays: 'step',
      });
    } else if (view.at + 1 < order.length && !preview) {
      setView({
        at: view.at + 1,
        step: 0,
        token: view.token + 1,
        from: index,
        moved: true,
        plays: 'auto',
        ended: false,
      });
    } else if (preview) {
      onClose();
    } else {
      setView({
        ...view,
        token: view.token + 1,
        from: null,
        moved: false,
        plays: 'none',
        ended: true,
      });
    }
  }, [view, stepCount, order.length, index, onClose, preview]);

  const previous = useCallback(() => {
    for (const each of [...running.current]) each.finish();
    if (view.ended) {
      setView({ ...view, token: view.token + 1, plays: 'none', ended: false, moved: false });
    } else if (view.step > 0) {
      setView({
        ...view,
        step: view.step - 1,
        token: view.token + 1,
        from: null,
        moved: false,
        plays: 'none',
      });
    } else if (view.at > 0) {
      const before = order[view.at - 1] ?? 0;
      setView({
        at: view.at - 1,
        step: sequences[before]?.steps.length ?? 0,
        token: view.token + 1,
        from: null,
        moved: false,
        plays: 'none',
        ended: false,
      });
    }
  }, [view, order, sequences]);

  // Slides timed to move on, and previews, carry on by themselves.
  useEffect(() => {
    if (view.ended) return;
    const after = slide?.transition?.advanceAfter;
    const finished = view.step >= stepCount;
    if (!preview && (after === undefined || !finished)) return;
    const moving = view.moved ? (slide?.transition?.duration ?? 0) : 0;
    const playing =
      view.plays === 'auto'
        ? lengthOf(sequence.auto)
        : view.plays === 'step'
          ? lengthOf(sequence.steps[view.step - 1] ?? [])
          : 0;
    const wait = (moving + playing + (preview ? 0.35 : (after ?? 0))) * 1000;
    const timer = window.setTimeout(next, wait);
    return () => window.clearTimeout(timer);
  }, [view, slide, stepCount, sequence, next, preview]);

  return { order, index, slide, sequence, stepCount, view, running, next, previous, goTo };
}
