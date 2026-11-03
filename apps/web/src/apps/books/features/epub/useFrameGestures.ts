/**
 * What pointers, wheels and keys do on the page. The frames run no scripts, so
 * every event is listened to from here, and the parts of the desktop that would
 * have heard an event bubble out of a normal element are told about it by hand.
 */
import { useEffect, useMemo, useRef, type RefObject } from 'react';

import type { BookFrame, FrameHandlers } from './frame';
import type { BookView } from './view';

const ZONE = 0.28;
const WHEEL_THRESHOLD = 36;
const WHEEL_QUIET_MS = 110;
const WHEEL_MAX_LOCK_MS = 900;
const PINCH_STEP = 24;
const SWIPE = 50;
const CLICK_SLOP = 5;
const EDGE = 64;

interface Options {
  view: RefObject<BookView | null>;
  root: RefObject<HTMLDivElement | null>;
  host: RefObject<HTMLDivElement | null>;
  poke: (edge: boolean) => void;
  toggleBars: () => void;
  changeFont: (step: number) => void;
  /** A press landed on the page, so anything floating over it closes. */
  onPress: () => void;
  /** The pointer came up with text selected in this frame. */
  onSelected: (frame: BookFrame, range: Range) => void;
  onLink: (frame: BookFrame, link: Element, event: MouseEvent) => void;
  /** A click that might be on a highlight; true if it was. */
  onMarkClick: (frame: BookFrame, event: MouseEvent) => boolean;
}

export function useFrameGestures(options: Options) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  return useMemo(() => {
    const press = { x: 0, y: 0 };
    const wheel = {
      total: 0,
      lockedAt: 0,
      pinch: 0,
      quiet: undefined as ReturnType<typeof setTimeout> | undefined,
    };

    /** Clicking the sides turns the page; the middle shows or hides the bars. */
    const stageClick = (fraction: number) => {
      const { view, toggleBars } = latest.current;
      const current = view.current;
      if (!current) return;
      if (current.mode === 'scroll') toggleBars();
      else if (fraction < ZONE) current.prev();
      else if (fraction > 1 - ZONE) current.next();
      else toggleBars();
    };

    const onWheel = (event: WheelEvent) => {
      const { view, changeFont } = latest.current;
      const current = view.current;
      if (!current) return;
      if (event.ctrlKey) {
        // A trackpad pinch, or ctrl and the wheel: the text gets bigger, not the whole page.
        event.preventDefault();
        wheel.pinch += event.deltaY;
        if (Math.abs(wheel.pinch) > PINCH_STEP) {
          changeFont(wheel.pinch < 0 ? 1 : -1);
          wheel.pinch = 0;
        }
        return;
      }
      if (current.mode === 'scroll') return;
      event.preventDefault();
      const scale = event.deltaMode === 1 ? 16 : 1;
      const delta =
        (Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY) * scale;
      const now = performance.now();
      clearTimeout(wheel.quiet);
      wheel.quiet = setTimeout(() => {
        wheel.total = 0;
        wheel.lockedAt = 0;
      }, WHEEL_QUIET_MS);
      // One swipe's momentum is one page, however long it coasts.
      if (wheel.lockedAt && now - wheel.lockedAt < WHEEL_MAX_LOCK_MS) return;
      wheel.total += delta;
      if (Math.abs(wheel.total) < WHEEL_THRESHOLD) return;
      if (wheel.total > 0) current.next();
      else current.prev();
      wheel.total = 0;
      wheel.lockedAt = now;
    };

    const handlers: FrameHandlers = {
      pointerDown: (_frame, event) => {
        press.x = event.clientX;
        press.y = event.clientY;
        const { host, onPress } = latest.current;
        onPress();
        // The frame's events stop at its document, and the window needs to hear of it to come forward.
        host.current?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      },
      pointerUp: (frame, event) => {
        const { view, onSelected } = latest.current;
        const moved = Math.abs(event.clientX - press.x);
        if (event.pointerType === 'touch' && moved > SWIPE) {
          if (event.clientX < press.x) view.current?.next();
          else view.current?.prev();
          return;
        }
        // The selection settles after pointerup.
        setTimeout(() => {
          view.current?.snap(frame);
          const selection = frame.win.getSelection();
          if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
          const range = selection.getRangeAt(0).cloneRange();
          if (range.toString().trim()) onSelected(frame, range);
        }, 0);
      },
      pointerMove: (event, frame) => {
        const { root, poke } = latest.current;
        const box = frame.el.getBoundingClientRect();
        const rootBox = root.current?.getBoundingClientRect();
        if (!rootBox) return;
        const y = box.top + event.clientY - rootBox.top;
        poke(y < EDGE || y > rootBox.height - EDGE);
      },
      click: (frame, event) => {
        const { view, root, onLink, onMarkClick } = latest.current;
        const selection = frame.win.getSelection();
        const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
        if (moved > CLICK_SLOP || (selection && !selection.isCollapsed)) return;
        root.current?.focus({ preventScroll: true });
        const target = event.target as Partial<Element> | null;
        const link = target?.closest?.('a[data-nb-spine], a[data-nb-url]');
        if (link) {
          onLink(frame, link, event);
          return;
        }
        if (onMarkClick(frame, event)) return;
        stageClick(view.current?.stageFraction(frame, event.clientX) ?? 0.5);
      },
      doubleClick: () => undefined,
      key: (event) => {
        // Keys typed in the frame go on to the reader and the desktop, as if it weren't there.
        const copy = new KeyboardEvent('keydown', {
          key: event.key,
          code: event.code,
          altKey: event.altKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
          repeat: event.repeat,
          bubbles: true,
          cancelable: true,
        });
        latest.current.root.current?.dispatchEvent(copy);
        if (copy.defaultPrevented) event.preventDefault();
      },
      wheel: onWheel,
      scroll: (frame) => {
        latest.current.view.current?.snap(frame);
      },
    };
    return { handlers, onWheel, stageClick };
  }, []);
}
