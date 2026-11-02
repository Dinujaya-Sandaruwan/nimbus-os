import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import styles from './OfficeRibbon.module.css';

/** How much of the row one press on an arrow moves. */
const PAGE = 0.7;

/**
 * The row of ribbon groups. When a window is too narrow for them it scrolls
 * sideways, with arrows at the ends that are cut off and the wheel moving it
 * along, so no group is out of a mouse's reach. The row's scrollbar stays
 * hidden, since it would cost the ribbon its height.
 */
export function RibbonGroups({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ before: false, after: false });

  // What's cut off changes with the window's width, the scroll and the groups.
  const measure = useRef(() => {
    const element = row.current;
    if (!element) return;
    const before = element.scrollLeft > 1;
    const after = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
    setMore((was) => (was.before === before && was.after === after ? was : { before, after }));
  });

  useEffect(() => {
    measure.current();
  });

  useEffect(() => {
    const element = row.current;
    if (!element) return;
    const update = measure.current;
    const onWheel = (event: WheelEvent) => {
      if (element.scrollWidth <= element.clientWidth) return;
      if (event.deltaX !== 0 || event.deltaY === 0) return;
      event.preventDefault();
      element.scrollLeft += event.deltaY;
    };
    element.addEventListener('scroll', update, { passive: true });
    element.addEventListener('wheel', onWheel, { passive: false });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(element);
    return () => {
      element.removeEventListener('scroll', update);
      element.removeEventListener('wheel', onWheel);
      observer?.disconnect();
    };
  }, []);

  const page = (direction: 1 | -1) => {
    const element = row.current;
    if (!element) return;
    element.scrollBy({ left: direction * element.clientWidth * PAGE, behavior: 'smooth' });
  };

  const arrow = (direction: 1 | -1, label: string, icon: ReactNode) => (
    <button
      type="button"
      className={styles.more}
      data-side={direction < 0 ? 'start' : 'end'}
      aria-label={label}
      title={label}
      tabIndex={-1}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        event.stopPropagation();
        page(direction);
      }}
    >
      {icon}
    </button>
  );

  return (
    <div className={styles.scroller}>
      <div ref={row} className={styles.groups}>
        {children}
      </div>
      {more.before && arrow(-1, 'Show earlier ribbon groups', <ChevronLeft size={14} />)}
      {more.after && arrow(1, 'Show more ribbon groups', <ChevronRight size={14} />)}
    </div>
  );
}
