import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useLatest } from '@/hooks/useLatest';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import type { PropertyValue } from '../../shared/markdown/frontmatter';
import { headingKey, parseNote, repeatsTitle } from '../../shared/markdown/blocks';
import { plainText } from '../../shared/markdown/inline';
import type { Resolver } from '../../shared/resolve';
import { watchMoves, type Arrival, type LeftView } from '../../shared/scrollAnchor';
import type { NoteTarget, VaultIo, VaultNavigator } from '../../shared/types';
import { takeFocus } from '../../shared/ui/focus';

import { BlockList } from './Blocks';
import { ReaderContext, type ReaderEnv } from './env';
import { footnoteNumbers } from './footnotes';
import { Properties } from './Properties';
import styles from './Reader.module.css';
import { anchorOf, readingLine, scrollToAnchor, scrollToTarget } from './scroll';

export interface NoteReaderProps {
  rel: string;
  text: string;
  root: string;
  io: VaultIo;
  index: Pick<VaultIndex, 'subscribe' | 'textOf'>;
  nav: VaultNavigator;
  resolver: Resolver;
  listed: boolean;
  onToggleTask: (line: number) => void;
  /** Sets a value in the frontmatter, by the property's place in it. */
  onChangeProperty?: (index: number, value: PropertyValue) => void;
  /** Offered on a note with nothing in it, as there's nothing else to do here. */
  onStartWriting?: () => void;
  /** Where to go in the note; a new object means go again. */
  target: NoteTarget | null;
  /** Where to start. Asked as the reader appears, by when the last view has said where it was. */
  arrival?: (width: number) => Arrival | null;
  /** Says where the note was left, for carrying over to the other view. */
  onLeave?: (view: LeftView, moved: boolean) => void;
  /** Tells the outline where the reading has got to. */
  onTopLine?: (line: number) => void;
}

export function NoteReader({
  rel,
  text,
  root,
  io,
  index,
  nav,
  resolver,
  listed,
  onToggleTask,
  onChangeProperty,
  onStartWriting,
  target,
  arrival,
  onLeave,
  onTopLine,
}: NoteReaderProps) {
  const parsed = useMemo(() => parseNote(text), [text]);
  const first = parsed.blocks[0];
  const echo =
    first?.type === 'heading' && first.level === 1 && repeatsTitle(plainText(first.children), rel)
      ? first
      : null;
  const body = useMemo(
    () => (echo ? parsed.blocks.slice(1) : parsed.blocks),
    [echo, parsed.blocks],
  );
  const scroller = useRef<HTMLDivElement>(null);
  const [scrollerElement, setScrollerElement] = useState<HTMLElement | null>(null);
  const latestToggle = useLatest(onToggleTask);
  const latestLeave = useLatest(onLeave);

  const env = useMemo<ReaderEnv>(
    () => ({
      rel,
      root,
      io,
      index,
      nav,
      resolve: (linked) => resolver.resolve(linked, rel),
      resolveFrom: (from) => (linked) => resolver.resolve(linked, from),
      listed,
      onToggleTask: (line) => latestToggle.current(line),
      scroller: scrollerElement,
      stack: [],
      footnotes: footnoteNumbers(parsed.footnotes),
    }),
    [rel, root, io, index, nav, resolver, listed, parsed.footnotes, latestToggle, scrollerElement],
  );

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const start = arrival?.(element.clientWidth) ?? null;
    const place = () => {
      if (start?.exact !== null && start?.exact !== undefined) element.scrollTop = start.exact;
      else if (start) scrollToAnchor(element, start.anchor);
    };
    place();
    const moves = watchMoves(element);
    // The title measures itself after this, which moves the text under the page's padding.
    const frame = requestAnimationFrame(() => {
      if (!moves.touched()) place();
    });
    return () => {
      cancelAnimationFrame(frame);
      moves.stop();
      // The latest is the point: the props as they are on leaving, not on arriving.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      latestLeave.current?.(
        {
          anchor: anchorOf(element),
          scrollTop: element.scrollTop,
          width: element.clientWidth,
        },
        moves.moved(),
      );
    };
    // Only as the reader first appears and goes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setScrollerElement(scroller.current);
    const element = scroller.current;
    if (element) {
      onTopLine?.(readingLine(element));
      // So the arrows and Space scroll straight away, as the editor's caret is ready too.
      takeFocus(element, { gently: true });
    }
    // Only as the reader first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (target && scroller.current) scrollToTarget(scroller.current, target, text);
    // Only when asked to go somewhere, not with each edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  return (
    <div
      ref={scroller}
      className={styles.scroller}
      data-note-scroller
      data-pane-focus
      tabIndex={-1}
      onScroll={(event) => onTopLine?.(readingLine(event.currentTarget))}
    >
      <ReaderContext.Provider value={env}>
        <article className={styles.page} data-note-page>
          {parsed.frontmatter && (
            <Properties frontmatter={parsed.frontmatter} onChange={onChangeProperty} />
          )}
          {echo && (
            // Still here, without a height, so the outline and links to it have a place to go.
            <h1
              className={styles.titleEcho}
              data-line={echo.line}
              data-heading={headingKey(plainText(echo.children))}
            >
              {plainText(echo.children)}
            </h1>
          )}
          <BlockList blocks={body} />
          {parsed.footnotes.length > 0 && (
            <section className={styles.footnotes} aria-label="Footnotes">
              <ol>
                {parsed.footnotes.map((footnote) => (
                  <li key={footnote.id} data-footnote={footnote.id} data-line={footnote.line}>
                    <BlockList blocks={footnote.blocks} />
                  </li>
                ))}
              </ol>
            </section>
          )}
          {!parsed.blocks.length && !parsed.frontmatter && (
            <p className={styles.blank}>
              This note is empty.
              {onStartWriting && (
                <>
                  {' '}
                  <button type="button" className={styles.startWriting} onClick={onStartWriting}>
                    Start writing
                  </button>
                </>
              )}
            </p>
          )}
        </article>
      </ReaderContext.Provider>
    </div>
  );
}
