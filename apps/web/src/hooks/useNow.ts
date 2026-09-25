import { useEffect, useState } from 'react';

/**
 * The current time, updated on each boundary of `resolution` milliseconds
 * (e.g. every full minute) so clocks tick exactly when the digits change.
 */
export function useNow(resolution = 1000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const delay = resolution - (Date.now() % resolution) + 5;
      timer = setTimeout(() => {
        setNow(new Date());
        schedule();
      }, delay);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [resolution]);

  return now;
}
