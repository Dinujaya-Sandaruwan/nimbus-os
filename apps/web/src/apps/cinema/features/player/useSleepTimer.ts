import { useEffect, useState } from 'react';

/** Minutes, or 'end' for the end of the film. */
export type SleepChoice = number | 'end' | null;

/** Counts minutes while the window's open, or stops at the film's end. */
export function useSleepTimer(video: HTMLVideoElement | null, say: (text: string) => void) {
  const [sleep, setSleep] = useState<SleepChoice>(null);

  useEffect(() => {
    if (typeof sleep !== 'number' || !video) return undefined;
    const timer = setTimeout(
      () => {
        video.pause();
        setSleep(null);
        say('Stopped by the timer');
      },
      sleep * 60 * 1000,
    );
    return () => clearTimeout(timer);
  }, [sleep, video, say]);

  return {
    sleep,
    chooseSleep: (choice: SleepChoice) => {
      setSleep(choice);
      say(choice === null ? 'Timer off' : 'Timer set');
    },
  };
}
