import { headingKey } from '../../shared/markdown/blocks';
import type { ScrollAnchor } from '../../shared/scrollAnchor';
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

/** Briefly marks a block that has just been gone to. */
export function flashBlock(element: Element) {
  const flash = styles.flash ?? '';
  element.classList.remove(flash);
  // Reading the layout restarts the animation when it lands on the same block twice.
  element.getBoundingClientRect();
  element.classList.add(flash);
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
  // A heading goes to the top, past the reading line, so the outline marks that one as here.
  element.scrollIntoView({ block: element.hasAttribute('data-heading') ? 'start' : 'center' });
  flashBlock(element);
  return true;
}

/** The blocks that are this note's own lines, not those of a note embedded in it. */
const ownLines = (scroller: HTMLElement) =>
  [...scroller.querySelectorAll<HTMLElement>('[data-line]')].filter(
    (element) => !element.parentElement?.closest(`.${styles.embed ?? 'embed'}`),
  );

/** The last block to start above the reading line, and how far down the view it is. */
export function anchorOf(scroller: HTMLElement): ScrollAnchor {
  if (scroller.scrollTop <= 1) return 'top';
  const top = scroller.getBoundingClientRect().top;
  const edge = top + scroller.clientHeight * READING_LINE;
  let anchor: ScrollAnchor = 'top';
  for (const element of ownLines(scroller)) {
    const box = element.getBoundingClientRect();
    // Inside a closed fold there's nothing to see, and no height.
    if (box.height > 0 && box.top <= edge) {
      anchor = { line: Number(element.dataset.line), offset: box.top - top };
    }
  }
  return anchor;
}

/** Puts a line back at its place in the view, partway through its block if it's within one. */
export function scrollToAnchor(scroller: HTMLElement, anchor: ScrollAnchor) {
  if (anchor === 'top') {
    scroller.scrollTop = 0;
    return;
  }
  let at: HTMLElement | null = null;
  let atLine = -1;
  let next: HTMLElement | null = null;
  let nextLine = Infinity;
  for (const element of ownLines(scroller)) {
    if (!element.getBoundingClientRect().height) continue;
    const line = Number(element.dataset.line);
    if (line <= anchor.line && line >= atLine) {
      at = element;
      atLine = line;
    } else if (line > anchor.line && line < nextLine) {
      next = element;
      nextLine = line;
    }
  }
  if (!at) {
    scroller.scrollTop = 0;
    return;
  }
  const box = at.getBoundingClientRect();
  const nextTop = next?.getBoundingClientRect().top ?? box.bottom;
  const through = (anchor.line - atLine) / Math.max(1, nextLine - atLine);
  const within = Number.isFinite(nextLine)
    ? Math.min(Math.max(0, nextTop - box.top) * through, box.height)
    : 0;
  const onScreen = box.top + within - scroller.getBoundingClientRect().top;
  scroller.scrollTop += onScreen - anchor.offset;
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
