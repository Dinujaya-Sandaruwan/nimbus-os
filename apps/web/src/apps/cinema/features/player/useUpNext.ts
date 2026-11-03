import { useEffect, useState } from 'react';

import type { FilmSource } from '../../shared/film';

const COUNT_FROM = 8;

interface Options {
  video: HTMLVideoElement | null;
  next: FilmSource | undefined;
  /** The viewer asked to stop at the end of this film. */
  stopAtEnd: boolean;
  onPlay: (film: FilmSource) => void;
  /** The countdown starts: anything sitting above its card has to go. */
  onStart: () => void;
}

/** The next film, counted down on screen so that it can be stopped. */
export function useUpNext({ video, next, stopAtEnd, onPlay, onStart }: Options) {
  const [countdown, setCountdown] = useState<number | null>(null);

  useEffect(() => {
    if (!video || !next || stopAtEnd) return undefined;
    const onEnded = () => {
      setCountdown(COUNT_FROM);
      onStart();
    };
    video.addEventListener('ended', onEnded);
    return () => video.removeEventListener('ended', onEnded);
  }, [video, next, stopAtEnd, onStart]);

  useEffect(() => {
    if (countdown === null || !next) return undefined;
    const timer = setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1);
      } else {
        setCountdown(null);
        onPlay(next);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown, next, onPlay]);

  // Going back to watch more means the viewer isn't done with this one yet.
  useEffect(() => {
    if (!video) return undefined;
    const stop = () => setCountdown(null);
    video.addEventListener('loadstart', stop);
    video.addEventListener('play', stop);
    video.addEventListener('seeking', stop);
    return () => {
      video.removeEventListener('loadstart', stop);
      video.removeEventListener('play', stop);
      video.removeEventListener('seeking', stop);
    };
  }, [video]);

  return { countdown, stopCountdown: () => setCountdown(null) };
}
