import { useEffect, type RefObject } from 'react';

import { send } from '@/system/linux/session';
import { linuxWindow } from '@/system/linux/store';

/** Placements sent while a window moves, at most this often. */
const INTERVAL = 40;

/**
 * Keeps the X window where its Nimbus window shows it: X gets the page
 * position and size of `host` whenever the window moves or resizes,
 * including every step of a drag. Scaled windows (opening, minimising,
 * Overview) are left alone until they are back to normal.
 */
export function usePlacement(xid: number, host: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = host.current;
    const frame = element?.closest<HTMLElement>('[data-window-id]');
    if (!element || !frame) return;

    let last = '';
    let lastAt = 0;
    let frameRequest = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const place = () => {
      frameRequest = 0;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      if (Math.abs(rect.width - element.offsetWidth) > 1) return;
      const x = Math.round(rect.left);
      const y = Math.round(rect.top);
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      const key = `${x} ${y} ${w} ${h}`;
      const info = linuxWindow(xid)?.info;
      if (key === last && info?.x === x && info.y === y && info.w === w && info.h === h) return;
      last = key;
      lastAt = performance.now();
      send({ kind: 'place', id: xid, x, y, w, h });
    };

    const schedule = () => {
      if (frameRequest || timer) return;
      const wait = INTERVAL - (performance.now() - lastAt);
      if (wait > 0) {
        timer = setTimeout(() => {
          timer = undefined;
          frameRequest = requestAnimationFrame(place);
        }, wait);
      } else {
        frameRequest = requestAnimationFrame(place);
      }
    };

    // Moves and springs change the frame's inline style; the title bar
    // coming and going changes the content's size.
    const mutations = new MutationObserver(schedule);
    mutations.observe(frame, { attributes: true, attributeFilter: ['style'] });
    const resizes = new ResizeObserver(schedule);
    resizes.observe(element);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      mutations.disconnect();
      resizes.disconnect();
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frameRequest);
      clearTimeout(timer);
    };
  }, [xid, host]);
}
