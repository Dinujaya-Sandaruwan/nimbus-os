import { useEffect, useRef, useState } from 'react';

/** Tracks whether an element is on (or near) screen. */
export function useNearScreen(root: HTMLElement | null, margin: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || !root) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setNear(entry.isIntersecting);
      },
      { root, rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [root, margin]);
  return [ref, near] as const;
}
