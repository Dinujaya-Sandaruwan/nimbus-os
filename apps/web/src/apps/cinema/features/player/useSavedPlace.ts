import { useEffect } from 'react';

import { usePrefs } from '../../shared/prefs';

/** Remembers where the film got to, and forgets it once it's over. */
export function useSavedPlace(video: HTMLVideoElement | null, filmId: string): void {
  useEffect(() => {
    if (!video) return undefined;
    const save = () => {
      const { currentTime: time, duration } = video;
      if (!Number.isFinite(duration) || duration <= 0 || time <= 0) return;
      const prefs = usePrefs.getState();
      if (time >= duration * 0.95) {
        prefs.forgetPlace(filmId);
        prefs.markWatched(filmId);
      } else {
        prefs.savePlace(filmId, { time, duration, at: Date.now() });
      }
    };
    const timer = setInterval(() => {
      if (!video.paused) save();
    }, 5000);
    video.addEventListener('pause', save);
    return () => {
      clearInterval(timer);
      video.removeEventListener('pause', save);
      save();
    };
  }, [video, filmId]);
}
