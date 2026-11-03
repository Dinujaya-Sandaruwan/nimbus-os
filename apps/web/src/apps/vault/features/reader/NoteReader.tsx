import { useEffect, useMemo, useRef, useState } from 'react';

import { useLatest } from '@/hooks/useLatest';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import { parseNote } from '../../shared/markdown/blocks';
import type { Resolver } from '../../shared/resolve';
import type { NoteTarget, VaultIo, VaultNavigator } from '../../shared/types';
import { takeFocus } from '../../shared/ui/focus';

import { BlockList } from './Blocks';
import { ReaderContext, type ReaderEnv } from './env';
import { footnoteNumbers } from './footnotes';
import { Properties } from './Properties';
import styles from './Reader.module.css';
import { readingLine, scrollToTarget } from './scroll';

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
  /** Where to go in the note; a new object means go again. */
  target: NoteTarget | null;
  /** The proportion of the way down to start at, when switching from the editor. */
  startRatio?: number;
  /** Tells the pane how far down the note is, for carrying over on a switch. */
  onScrollRatio?: (ratio: number) => void;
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
  target,
  startRatio,
  onScrollRatio,
  onTopLine,
}: NoteReaderProps) {
  const parsed = useMemo(() => parseNote(text), [text]);
  const scroller = useRef<HTMLDivElement>(null);
  const [scrollerElement, setScrollerElement] = useState<HTMLElement | null>(null);
  const latestToggle = useLatest(onToggleTask);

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

  useEffect(() => {
    setScrollerElement(scroller.current);
    const element = scroller.current;
    if (element && startRatio) {
      element.scrollTop = startRatio * (element.scrollHeight - element.clientHeight);
    }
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
      onScroll={(event) => {
        const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
        onScrollRatio?.(scrollTop / Math.max(1, scrollHeight - clientHeight));
        onTopLine?.(readingLine(event.currentTarget));
      }}
    >
      <ReaderContext.Provider value={env}>
        <article className={styles.page} data-note-page>
          {parsed.frontmatter && <Properties frontmatter={parsed.frontmatter} />}
          <BlockList blocks={parsed.blocks} />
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
            <p className={styles.blank}>This note is empty.</p>
          )}
        </article>
      </ReaderContext.Provider>
    </div>
  );
}
