import { headingKey } from '../../shared/markdown/blocks';
import { NOTE_END, READING_LINE } from '../../shared/topLine';
import type { NoteTarget } from '../../shared/types';

import styles from './Reader.module.css';

function nearestLine(scroller: HTMLElement, line: number): HTMLElement | null {
  let best: HTMLElement | null = null;
  let bestLine = -1;
  for (const element of scroller.querySelectorAll<HTMLElement>('[data-line]')) {
    const at = Number(element.dataset.line);
    // A later block is drawn after, so ties go to the innermost, most exact one.
    if (at <= line && at >= bestLine) {
      best = element;
      bestLine = at;
    }
  }
  return best;
}

/** Scrolls a note to a heading, block or line, and briefly marks where it landed. */
export function scrollToTarget(scroller: HTMLElement, target: NoteTarget, text: string): boolean {
  let element: HTMLElement | null = null;
  if (target.heading) {
    const key = headingKey(target.heading);
    element = scroller.querySelector(`[data-heading="${CSS.escape(key)}"]`);
  } else if (target.block) {
    const marker = new RegExp(`[ \\t]\\^${target.block.replace(/[^A-Za-z0-9-]/g, '')}[ \\t]*$`);
    const line = text.split('\n').findIndex((row) => marker.test(row));
    if (line !== -1) element = nearestLine(scroller, line);
  } else if (target.line !== undefined) {
    element = nearestLine(scroller, target.line);
  }
  if (!element) return false;
  const landed = element;
  landed.scrollIntoView({ block: 'center' });
  // Blocks further up take their real height as they come into view, which moves it.
  requestAnimationFrame(() => landed.scrollIntoView({ block: 'center' }));
  const flash = styles.flash ?? '';
  landed.classList.remove(flash);
  // Reading the layout restarts the animation when it lands on the same block twice.
  landed.getBoundingClientRect();
  landed.classList.add(flash);
  return true;
}

/** The line of the heading being read. Embedded notes' headings aren't this note's lines. */
export function readingLine(scroller: HTMLElement): number {
  const { scrollTop, scrollHeight, clientHeight } = scroller;
  if (scrollHeight > clientHeight && scrollTop + clientHeight >= scrollHeight - 2) return NOTE_END;
  const edge = scroller.getBoundingClientRect().top + clientHeight * READING_LINE;
  let line = -1;
  for (const heading of scroller.querySelectorAll<HTMLElement>(
    '[data-note-page] > [data-heading]',
  )) {
    if (heading.getBoundingClientRect().top > edge) break;
    line = Number(heading.dataset.line);
  }
  return line;
}
