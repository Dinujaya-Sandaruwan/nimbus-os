import { useEffect, useState } from 'react';

/** Minutes, or 'end' for the end of the film. */
export type SleepChoice = number | 'end' | null;

/** Counts minutes while the window's open, or stops at the film's end. */
export function useSleepTimer(video: HTMLVideoElement | null, say: (text: string) => void) {
  const [sleep, setSleep] = useState<SleepChoice>(null);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (endsAt === null || !video) return undefined;
    const tick = () => {
      const seconds = Math.ceil((endsAt - Date.now()) / 1000);
      if (seconds > 0) {
        setLeft(seconds);
        return;
      }
      video.pause();
      setSleep(null);
      setEndsAt(null);
      setLeft(null);
      say('Stopped by the timer');
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [endsAt, video, say]);

  // Back to Off once it's done, rather than looking as if it's still to come.
  useEffect(() => {
    if (sleep !== 'end' || !video) return undefined;
    const onEnded = () => {
      setSleep(null);
      say('Stopped at the end of the film');
    };
    video.addEventListener('ended', onEnded);
    return () => video.removeEventListener('ended', onEnded);
  }, [sleep, video, say]);

  return {
    sleep,
    /** Seconds until a timer in minutes stops the film. */
    left,
    chooseSleep: (choice: SleepChoice) => {
      const minutes = typeof choice === 'number' ? choice : null;
      setSleep(choice);
      setEndsAt(minutes === null ? null : Date.now() + minutes * 60_000);
      setLeft(minutes === null ? null : minutes * 60);
      if (choice === null) say('Timer off');
      else if (choice === 'end') say('Stops at the end of the film');
      else say(`Stops in ${String(choice)} min`);
    },
  };
}
