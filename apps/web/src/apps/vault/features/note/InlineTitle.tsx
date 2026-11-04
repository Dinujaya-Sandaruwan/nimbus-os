import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import { useLatest } from '@/hooks/useLatest';

import { noteTitle } from '../../shared/resolve';
import { Spinner } from '../../shared/ui';
import { focusPane } from '../../shared/ui/focus';
import { splitTyped } from '../../shared/ui/typingHold';
import { usePending } from '../../shared/ui/usePending';

import styles from './Note.module.css';

interface InlineTitleProps {
  rel: string;
  /** The element holding both the title and whichever view of the note is showing. */
  host: RefObject<HTMLElement | null>;
  /** Tells it to look again for the view's scroller, as a new view has just appeared. */
  view: string;
  /** Says what's wrong with the name, if it's one that can't be had. */
  onRename: (name: string) => Promise<string | null>;
  /** The note's just been made, so its name is ready to be typed over. */
  naming?: boolean;
  /** Ends the wait for a new note, handing over anything typed during it. */
  onNamed?: () => string;
  /** Takes what was typed past the name, for the note itself. */
  onTypedBody?: (text: string) => void;
}

/** Reading and both editors each scroll their own element; these are those. */
const SCROLLERS = '[data-note-scroller], .cm-scroller, textarea[aria-label="Note text"]';

const PROBLEM_MS = 5000;

/**
 * The note's name at the top of the page, where changing it renames the note.
 *
 * It lives outside the views so they can share it, floated over the top of
 * them. The views leave room for it (`--note-title-height`) and it moves with
 * their scrolling, so it reads as the first line of the page.
 */
export function InlineTitle({
  rel,
  host,
  view,
  onRename,
  naming,
  onNamed,
  onTypedBody,
}: InlineTitleProps) {
  const title = noteTitle(rel);
  const [draft, setDraft] = useState(title);
  const [problem, setProblem] = useState<string | null>(null);
  const pressedReturn = useRef(false);
  const { pending, run } = usePending();
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const cancelled = useRef(false);

  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    // Long names wrap like any heading, so the field grows to fit them.
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, [draft]);

  useEffect(() => {
    const body = host.current;
    const element = box.current;
    if (!body || !element) return;
    const place = (scroller: Element) => {
      const scrolled = scroller.scrollTop;
      element.style.transform = scrolled ? `translateY(${-scrolled}px)` : '';
      element.style.visibility = scrolled > element.offsetHeight ? 'hidden' : '';
      // The scroller keeps the same room each side for its bar, and the title has to match.
      const room = (scroller as HTMLElement).offsetWidth - scroller.clientWidth;
      element.style.left = element.style.right = `${room / 2}px`;
    };
    const onScroll = (event: Event) => {
      if (event.target instanceof Element && event.target.matches(SCROLLERS)) place(event.target);
    };
    const measure = () => {
      body.style.setProperty('--note-title-height', `${element.offsetHeight}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    body.addEventListener('scroll', onScroll, { capture: true, passive: true });
    // A view that's just appeared may start scrolled, or not, without saying so.
    const frame = requestAnimationFrame(() => {
      const scroller = body.querySelector(SCROLLERS);
      if (scroller) place(scroller);
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      body.removeEventListener('scroll', onScroll, { capture: true });
      body.style.removeProperty('--note-title-height');
    };
  }, [host, view]);

  const commit = (typed = draft) => {
    const name = typed.trim();
    const wasCancelled = cancelled.current;
    const fromReturn = pressedReturn.current;
    cancelled.current = false;
    pressedReturn.current = false;
    if (wasCancelled || !name || name === title) {
      setDraft(title);
      setProblem(null);
      return;
    }
    run(async () => {
      // On success this note gets a new path and a new title with it.
      const found = await onRename(name).catch(() => null);
      setProblem(found);
      if (found && fromReturn) {
        // Still being named, so it goes back to the field to be fixed.
        field.current?.focus();
        field.current?.select();
      } else {
        setDraft(title);
      }
    });
  };

  const commitLatest = useLatest(commit);
  const offered = useRef(false);
  useEffect(() => {
    // Only once: StrictMode's second go would select the name that's just been typed.
    if (!naming || offered.current) return;
    offered.current = true;
    const { name, body } = splitTyped(onNamed?.() ?? '');
    if (body !== null) {
      // Named and moved on from, all before the note had arrived.
      focusPane(host.current);
      pressedReturn.current = true;
      queueMicrotask(() => {
        if (body) onTypedBody?.(body);
        commitLatest.current(name);
      });
      return;
    }
    field.current?.focus();
    if (!name) {
      field.current?.select();
      return;
    }
    // At once, or the next key would land in the old name and take the place of this one.
    queueMicrotask(() => {
      flushSync(() => setDraft(name));
      field.current?.setSelectionRange(name.length, name.length);
    });
  }, [naming, onNamed, onTypedBody, host, commitLatest]);

  // Clicked away from it, so the old name is back: the reason doesn't need to stay for long.
  const showingOld = problem !== null && draft === title;
  useEffect(() => {
    if (!showingOld) return;
    const timer = setTimeout(() => setProblem(null), PROBLEM_MS);
    return () => clearTimeout(timer);
  }, [showingOld]);

  return (
    <div
      ref={box}
      className={styles.titleBox}
      // The title isn't inside the scroller, but scrolling over it should still work.
      onWheel={(event) => host.current?.querySelector(SCROLLERS)?.scrollBy(0, event.deltaY)}
    >
      <div className={styles.titleColumn}>
        <textarea
          ref={field}
          className={styles.title}
          rows={1}
          value={draft}
          readOnly={pending}
          aria-label="Note title"
          data-note-title=""
          aria-invalid={problem !== null}
          spellCheck={false}
          onChange={(event) => {
            setDraft(event.target.value.replace(/\r?\n/g, ' '));
            setProblem(null);
          }}
          onBlur={() => commit()}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') {
              event.preventDefault();
              pressedReturn.current = true;
              event.currentTarget.blur();
              focusPane(host.current);
            } else if (event.key === 'Escape') {
              event.preventDefault();
              cancelled.current = true;
              setDraft(title);
              event.currentTarget.blur();
              focusPane(host.current);
            }
          }}
        />
        {pending && (
          <span className={styles.titleBusy}>
            <Spinner size={14} />
          </span>
        )}
        {problem && (
          <p className={styles.titleProblem} role="alert">
            {problem}
          </p>
        )}
      </div>
    </div>
  );
}
