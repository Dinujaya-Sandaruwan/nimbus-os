/** Reading aloud from the place in view, marking each passage on the page. */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import type { EpubBook } from '../../shared/epub/book';
import { nodeAt } from '../../shared/epub/locator';
import { usePrefs } from '../../shared/prefs';

import type { BookFrame } from './frame';
import { chunksFrom, type SpokenChunk } from './speech';
import { Speaker, speechAvailable } from './voice/system';
import type { BookView, Target } from './view';


export function useReadAloud({
  book,
  view,
  go,
}: {
  book: EpubBook;
  view: RefObject<BookView | null>;
  go: (target: Target) => Promise<void>;
}) {
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const speaker = useRef<Speaker | null>(null);
  const painted = useRef<BookFrame | null>(null);
  const spoken = useRef<{ frame: BookFrame } | null>(null);

  const clearMark = () => {
    painted.current?.paint('nb-speech', []);
    painted.current = null;
  };

  const readFrom = useCallback(
    (frame: BookFrame, from: number, offset: number) => {
      spoken.current = { frame };
      const { speechRate, speechVoice } = usePrefs.getState();
      speaker.current?.start(chunksFrom(frame.leaves(), from, offset, frame.doc), 0, {
        rate: speechRate,
        voice: speechVoice,
        lang: book.language,
      });
    },
    [book],
  );

  const stop = useCallback(() => {
    speaker.current?.stop();
    clearMark();
    setPlaying(false);
    setPaused(false);
  }, []);

  useEffect(() => {
    if (!speechAvailable()) return;
    const made = new Speaker(
      (chunk: SpokenChunk) => {
        const frame = spoken.current?.frame;
        if (!frame) return;
        if (painted.current !== frame) clearMark();
        painted.current = frame;
        frame.paint('nb-speech', [chunk.range]);
        view.current?.reveal(frame, chunk.range);
      },
      () => {
        // The chapter has ended: on to the next, or stop if it was the last.
        const finished = spoken.current?.frame.spine;
        const next = finished === undefined ? null : book.neighbour(finished, 1);
        clearMark();
        if (next === null) {
          setPlaying(false);
          return;
        }
        void go({ spine: next }).then(() => {
          const frame = view.current?.frameFor(next);
          if (frame) readFrom(frame, 0, 0);
          else setPlaying(false);
        });
      },
    );
    speaker.current = made;
    return () => {
      made.stop();
      clearMark();
    };
  }, [book, go, readFrom, view]);

  const start = useCallback(() => {
    const current = view.current;
    const location = current?.location();
    if (!current || !location || !speaker.current) return;
    const frame = current.frameFor(location.spine);
    if (!frame) return;
    const node = nodeAt(frame.doc.body, location.path);
    const leaves = frame.leaves();
    const from = node ? Math.max(0, leaves.indexOf(node)) : 0;
    setPlaying(true);
    setPaused(false);
    readFrom(frame, from, node ? location.offset : 0);
  }, [readFrom, view]);

  const togglePause = useCallback(() => {
    const made = speaker.current;
    if (!made) return;
    if (made.paused) made.resume();
    else made.pause();
    setPaused(made.paused);
  }, []);

  const restart = useCallback(() => {
    // Rates and voices apply to what's spoken next, so begin again from the place in view.
    if (playing) start();
  }, [playing, start]);

  return { available: speechAvailable(), playing, paused, start, stop, togglePause, restart };
}

