import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import { parseNote, sliceBlock, sliceHeading } from '../../shared/markdown/blocks';
import { PreviewContext, type NotePreviews, type PreviewOptions } from '../../shared/preview';
import { noteTitle, type Resolver } from '../../shared/resolve';
import type { VaultIo, VaultNavigator } from '../../shared/types';
import { Skeleton } from '../../shared/ui';

import { BlockList } from './Blocks';
import { ReaderContext, type ReaderEnv } from './env';
import { footnoteNumbers } from './footnotes';
import styles from './HoverPreview.module.css';
import { placePreview, type PreviewPlace } from './previewPlace';
import readerStyles from './Reader.module.css';
import { useNoteText } from './useNoteText';

/** Long enough that moving across a page doesn't set them off. */
const REST = 350;
/** With a popover already up, the next link needn't wait as long. */
const NEXT = 120;
/** Time to cross the gap between a link and its popover. */
const GRACE = 220;
/** A long note isn't read here, so it needn't all be drawn. */
const MOST_BLOCKS = 60;

/** One timer between opening and closing, as whichever came last is what's wanted. */
class Timer {
  private id: number | undefined;
  isUp = false;

  setUp(up: boolean) {
    this.isUp = up;
  }

  start(work: () => void, wait: number) {
    this.stop();
    this.id = window.setTimeout(work, wait);
  }

  stop() {
    window.clearTimeout(this.id);
  }
}

interface Showing {
  rel: string;
  heading: string | null;
  block: string | null;
  anchor: Element;
  place: PreviewPlace;
  host: Element;
}

interface HostProps {
  root: string;
  io: VaultIo;
  index: Pick<VaultIndex, 'subscribe' | 'textOf'>;
  nav: VaultNavigator;
  resolver: Resolver;
  listed: boolean;
  children: ReactNode;
}

/** Previews a note when the pointer rests on anything inside that stands for one. */
export function HoverPreviewHost({ root, io, index, nav, resolver, listed, children }: HostProps) {
  const [showing, setShowing] = useState<Showing | null>(null);
  const [timer] = useState(() => new Timer());
  const popover = useRef<HTMLDivElement>(null);
  const isUp = showing !== null;
  useEffect(() => timer.setUp(isUp), [timer, isUp]);

  const cancel = useCallback(() => {
    timer.stop();
    setShowing(null);
  }, [timer]);

  const leave = useCallback(() => {
    timer.start(() => setShowing(null), GRACE);
  }, [timer]);

  const show = useCallback(
    (anchor: Element, rel: string, options: PreviewOptions) => {
      const wait = timer.isUp ? NEXT : (options.delay ?? REST);
      timer.start(() => {
        // Anchors can go while the timer runs, as rows do when a folder closes.
        if (!anchor.isConnected) return;
        const host = anchor.closest('[data-vault-shell]') ?? document.body;
        const inside = host.getBoundingClientRect();
        const box = anchor.getBoundingClientRect();
        setShowing({
          rel,
          heading: options.heading ?? null,
          block: options.block ?? null,
          anchor,
          host,
          place: placePreview(
            {
              left: box.left - inside.left,
              right: box.right - inside.left,
              top: box.top - inside.top,
              bottom: box.bottom - inside.top,
            },
            { width: inside.width, height: inside.height },
            options.side ?? 'below',
          ),
        });
      }, wait);
    },
    [timer],
  );

  const previews = useMemo<NotePreviews>(() => ({ show, leave, cancel }), [show, leave, cancel]);

  useEffect(() => () => timer.stop(), [timer]);

  useEffect(() => {
    if (!isUp) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Taken first, so Esc closes this and nothing else.
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    const isOutside = (event: Event) =>
      !(event.target instanceof Node && popover.current?.contains(event.target));
    // Scrolling moves the link away from the popover, and any click means attention's elsewhere.
    const onAway = (event: Event) => {
      if (isOutside(event)) cancel();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onAway, true);
    window.addEventListener('pointerdown', onAway, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onAway, true);
      window.removeEventListener('pointerdown', onAway, true);
    };
  }, [isUp, cancel]);

  // Whatever's clicked in the preview takes over from it.
  const closingNav = useMemo<VaultNavigator>(
    () => ({
      open: (rel, options) => {
        cancel();
        return nav.open(rel, options);
      },
      follow: (target, from, options) => {
        cancel();
        return nav.follow(target, from, options);
      },
      search: (query) => {
        cancel();
        nav.search(query);
      },
    }),
    [nav, cancel],
  );

  const env = useMemo<ReaderEnv | null>(() => {
    if (!showing) return null;
    return {
      rel: showing.rel,
      root,
      io,
      index,
      nav: closingNav,
      resolve: (linked) => resolver.resolve(linked, showing.rel),
      resolveFrom: (from) => (linked) => resolver.resolve(linked, from),
      listed,
      onToggleTask: null,
      scroller: null,
      stack: [],
      footnotes: new Map(),
    };
  }, [showing, root, io, index, closingNav, resolver, listed]);

  return (
    <PreviewContext.Provider value={previews}>
      {children}
      {showing &&
        env &&
        createPortal(
          // No previews of previews: one popover at a time stays easy to get out of.
          <PreviewContext.Provider value={null}>
            <div
              ref={popover}
              className={styles.popover}
              role="dialog"
              aria-label={`Preview of ${noteTitle(showing.rel)}`}
              data-vault-preview
              style={showing.place}
              onMouseEnter={() => timer.stop()}
              onMouseLeave={leave}
              // Portals bubble through React: the app beneath shouldn't hear about this.
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.stopPropagation()}
            >
              <PreviewBody
                key={`${showing.rel}#${showing.heading ?? ''}#${showing.block ?? ''}`}
                env={env}
                heading={showing.heading}
                block={showing.block}
              />
            </div>
          </PreviewContext.Provider>,
          showing.host,
        )}
    </PreviewContext.Provider>
  );
}

function PreviewBody({
  env,
  heading,
  block,
}: {
  env: ReaderEnv;
  heading: string | null;
  block: string | null;
}) {
  const { text, loading } = useNoteText(env.rel, env);
  const part = useMemo(() => {
    if (text === null) return null;
    // A heading that's gone shows the note rather than nothing.
    if (heading) return sliceHeading(text, heading) ?? text;
    if (block) return sliceBlock(text, block) ?? text;
    return text;
  }, [text, heading, block]);
  const parsed = useMemo(() => (part === null ? null : parseNote(part)), [part]);
  const inner = useMemo(
    () => ({ ...env, footnotes: footnoteNumbers(parsed?.footnotes ?? []) }),
    [env, parsed],
  );

  return (
    <>
      <div className={styles.title}>{noteTitle(env.rel)}</div>
      {loading ? (
        <Skeleton />
      ) : parsed ? (
        parsed.blocks.length > 0 ? (
          <ReaderContext.Provider value={inner}>
            <article className={`${readerStyles.page} ${styles.page}`} data-note-page>
              <BlockList blocks={parsed.blocks.slice(0, MOST_BLOCKS)} />
            </article>
          </ReaderContext.Provider>
        ) : (
          <p className={styles.quiet}>This note is empty.</p>
        )
      ) : (
        <p className={styles.quiet}>This note can’t be shown.</p>
      )}
    </>
  );
}
