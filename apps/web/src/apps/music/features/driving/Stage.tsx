/**
 * Holds YouTube's player. It's placed over whichever slot is asking for it and
 * never moved in the page, since moving an iframe reloads it. Nothing is drawn
 * over it, and it's never smaller than 200 by 200 px, as YouTube's terms ask.
 */
import { useEffect, useLayoutEffect, useRef } from 'react';

import { useWindowsStore } from '@/stores/windows';
import { useWindow } from '@/shell/window/WindowContext';

import { offsetWithin, useActiveSlot } from '../../shared/stage';

import { setStreamHost, streamEngine, useStreamStore } from './stream';
import styles from './Stage.module.css';

const MIN_SIZE = 200;

/** Minimised or on another Space: the player can't be seen, so it pauses. */
function useWindowHidden(): boolean {
  const { id } = useWindow();
  return useWindowsStore((state) => {
    const entry = state.windows[id];
    return !entry || entry.minimized || entry.space !== state.activeSpace;
  });
}

export function Stage() {
  const frame = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const showing = useStreamStore((s) => s.showing);
  const slot = useActiveSlot();
  const hidden = useWindowHidden();

  useEffect(() => {
    setStreamHost(host.current);
    return () => {
      streamEngine.dispose();
      setStreamHost(null);
    };
  }, []);

  useEffect(() => {
    streamEngine.setHidden(hidden);
  }, [hidden]);

  const visible = showing && slot !== null;

  useLayoutEffect(() => {
    const element = frame.current;
    const root = element?.offsetParent as HTMLElement | null;
    if (!element || !root || !slot) return;
    const place = () => {
      const box = offsetWithin(slot, root);
      element.style.transform = `translate(${box.x}px, ${box.y}px)`;
      element.style.width = `${Math.max(MIN_SIZE, box.width)}px`;
      element.style.height = `${Math.max(MIN_SIZE, box.height)}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(slot);
    observer.observe(root);
    return () => observer.disconnect();
  }, [slot]);

  return (
    <div ref={frame} className={styles.stage} data-visible={visible || undefined}>
      <div ref={host} className={styles.host} />
    </div>
  );
}
