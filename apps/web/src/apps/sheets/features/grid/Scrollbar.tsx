import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';

import { sheetAxes } from '../../shared/layout/axes';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { clampScroll, scrollExtents, type Extent } from './scrolling';
import styles from './Scrollbar.module.css';

interface ScrollbarProps {
  orientation: 'vertical' | 'horizontal';
  value: number;
  extent: Extent;
  /** The visible length, which a click on the track scrolls by. */
  page: number;
  /** What an arrow scrolls by: a row or a column. */
  step: number;
  onChange: (value: number) => void;
}

/** Repeats `run` while a button is held, as scroll arrows do. */
function useRepeat() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  return {
    start(run: () => unknown) {
      stop();
      if (run() === false) return;
      const again = (delay: number) => {
        timer.current = setTimeout(() => {
          if (run() !== false) again(50);
        }, delay);
      };
      again(350);
    },
    stop,
  };
}

/** An Excel-style scroll bar: arrows at the ends and a thumb sized to what shows. */
function Scrollbar({ orientation, value, extent, page, step, onChange }: ScrollbarProps) {
  const vertical = orientation === 'vertical';
  const track = useRef<HTMLDivElement>(null);
  const [length, setLength] = useState(0);
  const latest = useRef({ value, onChange });
  useLayoutEffect(() => {
    latest.current = { value, onChange };
  });
  const repeat = useRepeat();

  useEffect(() => {
    const element = track.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() =>
      setLength(vertical ? element.clientHeight : element.clientWidth),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [vertical]);

  const thumb = Math.min(length, Math.max(16, (length * page) / Math.max(extent.span, 1)));
  const room = Math.max(1, length - thumb);
  const range = Math.max(1, extent.span - page);
  const at = Math.max(0, Math.min(room, (value / range) * room));

  const scrollBy = (delta: number) => latest.current.onChange(latest.current.value + delta);

  const dragThumb = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    event.preventDefault();
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    const start = vertical ? event.clientY : event.clientX;
    const from = value;
    // The extent stays as it was for the drag, so the thumb follows the pointer.
    const perPixel = range / room;
    const move = (e: PointerEvent) =>
      latest.current.onChange(from + ((vertical ? e.clientY : e.clientX) - start) * perPixel);
    const end = () => {
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', end);
      element.removeEventListener('pointercancel', end);
    };
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', end);
    element.addEventListener('pointercancel', end);
  };

  const pageTrack = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const pointer = vertical ? event.clientY - box.top : event.clientX - box.left;
    repeat.start(() => {
      const thumbAt = (latest.current.value / range) * room;
      if (pointer >= thumbAt && pointer <= thumbAt + thumb) return false;
      scrollBy(pointer < thumbAt ? -page : page);
      return true;
    });
  };

  const Back = vertical ? ChevronUp : ChevronLeft;
  const On = vertical ? ChevronDown : ChevronRight;
  return (
    <div className={vertical ? styles.vertical : styles.horizontal} aria-hidden>
      <button
        type="button"
        className={styles.arrow}
        tabIndex={-1}
        onPointerDown={(event) => {
          event.preventDefault();
          repeat.start(() => scrollBy(-step));
        }}
        onPointerUp={repeat.stop}
        onPointerLeave={repeat.stop}
      >
        <Back size={12} />
      </button>
      <div
        ref={track}
        className={styles.track}
        onPointerDown={pageTrack}
        onPointerUp={repeat.stop}
        onPointerLeave={repeat.stop}
      >
        <div
          className={styles.thumb}
          style={vertical ? { top: at, height: thumb } : { left: at, width: thumb }}
          onPointerDown={dragThumb}
        />
      </div>
      <button
        type="button"
        className={styles.arrow}
        tabIndex={-1}
        onPointerDown={(event) => {
          event.preventDefault();
          repeat.start(() => scrollBy(step));
        }}
        onPointerUp={repeat.stop}
        onPointerLeave={repeat.stop}
      >
        <On size={12} />
      </button>
    </div>
  );
}

/** The sheet's scroll state along one axis, and a setter that keeps it within the sheet. */
function useAxisScroll(axis: 'x' | 'y') {
  const store = useSheetsStore();
  const sheet = useSheets(activeSheetOf);
  const revision = useSheets((state) => state.revision);
  const scroll = useSheets((state) => state.scroll);
  const viewport = useSheets((state) => state.viewport);
  const layout = useSheets((state) => state.revisions.layout(state.activeSheet));
  const axes = sheetAxes(sheet, layout);
  const extents = scrollExtents(sheet, axes, scroll, viewport, revision);
  const frozen =
    axis === 'y'
      ? axes.rows.offset(sheet.freeze?.rows ?? 0)
      : axes.cols.offset(sheet.freeze?.cols ?? 0);
  return {
    value: scroll[axis],
    extent: extents[axis],
    page: Math.max(1, (axis === 'y' ? viewport.height : viewport.width) - frozen),
    step: axis === 'y' ? axes.rows.base : axes.cols.base,
    onChange: (value: number) => {
      const state = store.getState();
      const next = clampScroll(
        sheet,
        axes,
        state.viewport,
        axis === 'x' ? value : state.scroll.x,
        axis === 'y' ? value : state.scroll.y,
      );
      state.scrollTo(next.x, next.y);
    },
  };
}

/** The sheet's vertical scroll bar, at the grid's right. */
export function VerticalScrollbar() {
  return <Scrollbar orientation="vertical" {...useAxisScroll('y')} />;
}

/** The sheet's horizontal scroll bar, which shares the bottom strip with the sheet tabs. */
export function HorizontalScrollbar() {
  return <Scrollbar orientation="horizontal" {...useAxisScroll('x')} />;
}
