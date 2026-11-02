import { useEffect, useState } from 'react';

/** Characters a second, about as fast as someone says them. */
const SPEED = 32;

/**
 * How much of `text` has been "said" since the component mounted, growing
 * a character at a time, or all of it at once when motion is reduced.
 * Mount afresh (with a new `key`) for each new line.
 */
export function useTypewriter(text: string, instant: boolean): string {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (instant) return;
    const started = performance.now();
    const timer = setInterval(() => {
      const next = Math.ceil(((performance.now() - started) / 1000) * SPEED);
      setCount(next);
      if (next >= text.length) clearInterval(timer);
    }, 1000 / SPEED);
    return () => clearInterval(timer);
  }, [text, instant]);

  return instant ? text : text.slice(0, count);
}
