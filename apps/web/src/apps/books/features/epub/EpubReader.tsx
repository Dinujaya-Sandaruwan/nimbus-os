/** An open EPUB: the page in its frames and everything around it. */
import { Bookmark, Focus, Headphones, ListTree, NotebookPen, Search, Type, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { openUrl } from '@/system/open';

import chrome from '../../shared/chrome.module.css';
import type { EpubBook } from '../../shared/epub/book';
import { anchorOf, nodeAt } from '../../shared/epub/locator';
import styles from '../../shared/panels.module.css';
import { FONT_LIMITS, usePrefs } from '../../shared/prefs';
import { NotesPanel } from '../../shared/reader/NotesPanel';
import { ContentsList, SearchPanel, Sidebar, type OutlineRow } from '../../shared/reader/panels';
import { NoteEditor, SelectionBar, type StageRect } from '../../shared/reader/popovers';
import { ReaderFrame } from '../../shared/reader/ReaderFrame';
import { Scrubber } from '../../shared/reader/Scrubber';
import { useChromeFade, useKeepFocus } from '../../shared/reader/useChrome';
import { useReaderTheme } from '../../shared/reader/useReaderTheme';
import { useBookState, useBooksStore } from '../../shared/store';
import { newId, type EpubLocation, type Highlight, type HighlightColor } from '../../shared/types';
import { IconButton, MessageScreen, Spinner } from '../../shared/ui';
import { useDelayed } from '../../shared/usePending';

import { AppearancePopover } from './AppearancePopover';
import { isNoteLink, isNoteTarget, noteParagraphs } from './footnote';
import { FootnotePopover, type Footnote } from './FootnotePopover';
import type { BookFrame } from './frame';
import { excerptAt, fragmentTarget } from './locate';
import { paintFrame, type Marks } from './paintFrame';
import { ReadAloudDock } from './ReadAloud';
import { timeLeft } from './stats';
import { chapterLabel, useBookSearch } from './useBookSearch';
import { useEpubMenus } from './useEpubMenus';
import { useEpubView, type Place } from './useEpubView';
import { useFrameGestures } from './useFrameGestures';
import { useReadAloud } from './useReadAloud';
import type { BookView, Target } from './view';

type Panel = 'toc' | 'search' | 'notes';

interface Selected {
  frame: BookFrame;
  range: Range;
  rect: StageRect;
  /** The highlight this is, if it's an existing one rather than a new selection. */
  highlight: Highlight | null;
}

const targetOf = (location: EpubLocation): Target => ({
  spine: location.spine,
  path: location.path || undefined,
  offset: location.offset,
  fraction: location.fraction,
});

export function EpubReader({ id, book, onClose }: { id: string; book: EpubBook; onClose: () => void }) {
  const win = useWindow();
  const theme = useReaderTheme();
  const state = useBookState(id);
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const view = useRef<BookView | null>(null);

  const [panel, setPanel] = useState<Panel | null>(null);
  const [appearance, setAppearance] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [editing, setEditing] = useState<Selected | null>(null);
  const [footnote, setFootnote] = useState<Footnote | null>(null);
  const [history, setHistory] = useState<EpubLocation[]>([]);
  const [pendingToc, setPendingToc] = useState<string | null>(null);
  const [stageWidth, setStageWidth] = useState(800);
  const [here, setHere] = useState(false);

  const hold = panel !== null || appearance || selected !== null || editing !== null;
  const { shown, focus, poke, toggle, toggleFocus } = useChromeFade(hold);
  useKeepFocus(root, win.focused);
  const layout = usePrefs((prefs) => prefs.layout);
  const search = useBookSearch(book);
  const { highlights, bookmarks } = state;

  const marks = useRef<Marks>({ highlights, hits: search.hits, active: search.active });
  const paint = useCallback((frame: BookFrame) => {
    paintFrame(frame, marks.current);
  }, []);
  // New highlights and search results show on the pages already open.
  useEffect(() => {
    marks.current = { highlights, hits: search.hits, active: search.active };
    for (const frame of view.current?.frames() ?? []) paint(frame);
  }, [highlights, search.hits, search.active, paint]);

  const changeFont = useCallback((step: number) => {
    const { fontSize, set } = usePrefs.getState();
    set({ fontSize: Math.max(FONT_LIMITS.min, Math.min(FONT_LIMITS.max, fontSize + step)) });
  }, []);

  const openPanel = useCallback((name: Panel) => {
    setPanel(name);
  }, []);

  const clearPopovers = useCallback(() => {
    setSelected(null);
    setEditing(null);
    setFootnote(null);
    setAppearance(false);
  }, []);

  const toStage = (frame: BookFrame, rect: DOMRect): StageRect | null =>
    view.current?.toStage(frame, rect) ?? null;

  const { handlers, onWheel, stageClick } = useFrameGestures({
    view,
    root,
    host,
    poke,
    toggleBars: toggle,
    changeFont,
    onPress: clearPopovers,
    onSelected: (frame, range) => {
      const first = range.getClientRects()[0] ?? range.getBoundingClientRect();
      const box = range.getBoundingClientRect();
      const rect = toStage(frame, new DOMRect(box.left, first.top, box.width, box.height));
      if (rect) setSelected({ frame, range, rect, highlight: null });
    },
    onLink: (frame, link, event) => {
      followLink(frame, link, event);
    },
    onMarkClick: (frame, event) => {
      const onMark = hitHighlight(frame, event);
      if (onMark) setSelected(onMark);
      return onMark !== null;
    },
  });

  const onPlace = useCallback((next: Place) => {
    setPlace(next);
  }, []);
  const { ready, navigating, chapterError, go } = useEpubView({
    id,
    book,
    viewRef: view,
    hostRef: host,
    theme,
    handlers,
    onFrame: paint,
    onPlace,
  });
  const showNavigating = useDelayed(navigating);
  const showLoading = useDelayed(!ready);
  const aloud = useReadAloud({ book, view, go });
  const stopAloud = aloud.controller.stop;
  // The voice stops at the moment of leaving, not when the closing animation has finished.
  const leave = useCallback(() => {
    stopAloud();
    onClose();
  }, [onClose, stopAloud]);

  useEffect(() => {
    useBooksStore.getState().markOpened(id);
  }, [id]);

  useEffect(() => {
    win.setTitle(book.title);
  }, [book, win]);

  useEffect(() => {
    if (ready) root.current?.focus({ preventScroll: true });
  }, [ready]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setStageWidth(element.clientWidth);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  // The bookmark button shows whether the page in view holds a bookmark.
  useEffect(() => {
    const current = view.current;
    const marked =
      place !== null &&
      current !== null &&
      bookmarks.some((mark) => mark.location.kind === 'epub' && current.isVisible(mark.location));
    const timer = setTimeout(() => {
      setHere(marked);
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [place, bookmarks]);

  /** Goes somewhere you might want to come back from. */
  const jump = useCallback(
    async (target: Target) => {
      const from = view.current?.location();
      if (from) setHistory((all) => [...all.slice(-19), from]);
      poke(true);
      await go(target);
    },
    [go, poke],
  );

  const goBack = () => {
    const previous = history.at(-1);
    if (!previous) return;
    setHistory(history.slice(0, -1));
    void go(targetOf(previous));
  };

  const toggleBookmark = () => {
    const current = view.current;
    const location = current?.location();
    if (!current || !location || !place) return;
    const { addBookmark, removeBookmark } = useBooksStore.getState();
    const existing = bookmarks.find(
      (mark) => mark.location.kind === 'epub' && current.isVisible(mark.location),
    );
    if (existing) {
      removeBookmark(id, existing.id);
      return;
    }
    const frame = current.frameFor(location.spine);
    const node = frame ? nodeAt(frame.doc.body, location.path) : null;
    addBookmark(id, {
      id: newId(),
      location,
      label: place.entry?.label ?? chapterLabel(book, location.spine),
      excerpt: frame && node ? excerptAt(frame, node, location.offset) : '',
      progress: place.progress,
      createdAt: Date.now(),
    });
  };

  const addHighlight = (item: Selected, color: HighlightColor, note = ''): void => {
    const anchor = anchorOf(item.frame.doc.body, item.range);
    if (!anchor) return;
    useBooksStore.getState().addHighlight(id, {
      id: newId(),
      anchor: { kind: 'epub', spine: item.frame.spine, ...anchor },
      color,
      text: item.range.toString().replace(/\s+/g, ' ').trim(),
      note,
      label: place?.entry?.label ?? chapterLabel(book, item.frame.spine),
      progress: place?.progress ?? 0,
      createdAt: Date.now(),
    });
    item.frame.win.getSelection()?.removeAllRanges();
  };

  function followLink(frame: BookFrame, link: Element, event: MouseEvent): void {
    const url = link.getAttribute('data-nb-url');
    if (url) {
      if (/^https?:/i.test(url)) openUrl(url);
      return;
    }
    const spineText = link.getAttribute('data-nb-spine');
    if (spineText === null) return;
    const spine = Number(spineText);
    const fragment = link.getAttribute('data-nb-frag') ?? undefined;
    if (!fragment) {
      void jump({ spine });
      return;
    }
    void book.chapterDocument(spine).then((doc) => {
      const target = fragmentTarget(doc, fragment);
      const paragraphs = target && (isNoteLink(link) || isNoteTarget(target)) ? noteParagraphs(target) : [];
      if (paragraphs.length === 0) {
        void jump({ spine, fragment });
        return;
      }
      const box = toStage(frame, new DOMRect(event.clientX, event.clientY, 0, 16));
      setFootnote({ paragraphs, x: box?.left ?? 0, y: box?.top ?? 0, spine, fragment });
    });
  }

  function hitHighlight(frame: BookFrame, event: MouseEvent): Selected | null {
    if (frame.annotations.size === 0) return null;
    const caret = frame.doc.caretPositionFromPoint(event.clientX, event.clientY);
    if (!caret) return null;
    for (const [markId, range] of frame.annotations) {
      if (range.comparePoint(caret.offsetNode, caret.offset) !== 0) continue;
      const highlight = highlights.find((mark) => mark.id === markId);
      const rect = toStage(frame, range.getBoundingClientRect());
      if (highlight && rect) return { frame, range, rect, highlight };
    }
    return null;
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (/^(input|textarea|select)$/i.test(target.tagName)) return;
    const current = view.current;
    if (!current) return;
    const { key, code } = event;
    const plain = !event.altKey && !event.metaKey && !event.ctrlKey;
    const paged = current.mode === 'paged';
    let handled = true;
    if (event.altKey && code === 'BracketLeft') goBack();
    else if (event.altKey && code === 'KeyF') setPanel('search');
    else if (event.altKey && code === 'Equal') changeFont(1);
    else if (event.altKey && code === 'Minus') changeFont(-1);
    else if (!plain) handled = false;
    else if (key === 'ArrowRight' || key === 'PageDown' || (key === ' ' && !event.shiftKey)) current.next();
    else if (key === 'ArrowLeft' || key === 'PageUp' || (key === ' ' && event.shiftKey)) current.prev();
    else if (key === 'ArrowDown' && paged) current.next();
    else if (key === 'ArrowUp' && paged) current.prev();
    else if (key === 'Home' && place) void go({ spine: place.location.spine });
    else if (key === 'End' && place) void go({ spine: place.location.spine, atEnd: true });
    else if (key === 't') setPanel(panel === 'toc' ? null : 'toc');
    else if (key === '/') setPanel('search');
    else if (key === 'n') setPanel(panel === 'notes' ? null : 'notes');
    else if (key === 'b') toggleBookmark();
    else if (key === 'f') toggleFocus();
    else if (key === 'l') leave();
    else if (key === 'Escape') {
      if (selected || editing || footnote || appearance) clearPopovers();
      else if (panel) setPanel(null);
      else if (focus) toggleFocus();
      else leave();
    } else handled = false;
    if (handled) event.preventDefault();
  };

  const tocRows = useMemo<OutlineRow[]>(
    () => book.flatToc.map((entry) => ({ id: entry.id, label: entry.label, depth: entry.depth })),
    [book],
  );

  const tipFor = useCallback(
    (fraction: number) => {
      const label = chapterLabel(book, book.positionAt(fraction).spine);
      const percent = `${String(Math.round(fraction * 100))}%`;
      return label ? `${percent}  ${label}` : percent;
    },
    [book],
  );

  const { finished } = state;
  const onFinished = useCallback(() => {
    useBooksStore.getState().setFinished(id, !finished);
  }, [finished, id]);
  useEpubMenus({
    windowId: win.id,
    finished,
    onClose: leave,
    onPanel: openPanel,
    onFinished,
    onFont: changeFont,
    onFocus: toggleFocus,
  });

  const progress = place?.progress ?? state.progress;
  const togglePanel = (name: Panel) => {
    setPanel(panel === name ? null : name);
  };
  const closePanel = () => {
    setPanel(null);
  };

  return (
    <ReaderFrame
      theme={theme}
      title={book.title}
      subtitle={place?.entry?.label ?? book.author}
      chromeShown={shown}
      focusMode={focus}
      onBack={leave}
      container={root}
      onKeyDown={onKeyDown}
      onPoke={poke}
      folio={layout === 'scroll' ? undefined : `${String(Math.round(progress * 100))}%`}
      leftTools={
        <IconButton
          label="Contents"
          active={panel === 'toc'}
          onClick={() => {
            togglePanel('toc');
          }}
        >
          <ListTree size={16} />
        </IconButton>
      }
      rightTools={
        <>
          <IconButton
            label="Search"
            active={panel === 'search'}
            onClick={() => {
              togglePanel('search');
            }}
          >
            <Search size={15} />
          </IconButton>
          <IconButton
            label="Notes and bookmarks"
            active={panel === 'notes'}
            onClick={() => {
              togglePanel('notes');
            }}
          >
            <NotebookPen size={15} />
          </IconButton>
          <IconButton
            label={here ? 'Remove bookmark' : 'Bookmark this page'}
            active={here}
            onClick={toggleBookmark}
          >
            <Bookmark size={15} fill={here ? 'currentColor' : 'none'} />
          </IconButton>
          <span className={chrome.toolDivider} />
          <IconButton
            label={aloud.playing ? 'Stop reading aloud' : 'Read aloud'}
            active={aloud.playing}
            onClick={aloud.playing ? aloud.controller.stop : aloud.controller.start}
          >
            <Headphones size={15} />
          </IconButton>
          <IconButton label="Focus mode" active={focus} onClick={toggleFocus}>
            <Focus size={15} />
          </IconButton>
          <IconButton
            label="Appearance"
            active={appearance}
            onClick={() => {
              setAppearance(!appearance);
            }}
          >
            <Type size={15} />
          </IconButton>
        </>
      }
      leftPanel={
        panel === 'toc' && (
          <Sidebar side="left" title="Contents" onClose={closePanel}>
            <ContentsList
              rows={tocRows}
              current={place?.entry?.id ?? null}
              pending={pendingToc}
              empty="This book has no table of contents."
              onSelect={(row) => {
                const entry = book.flatToc.find((item) => item.id === row);
                if (!entry) return;
                setPendingToc(row);
                void jump({ spine: entry.spine, fragment: entry.fragment ?? undefined }).finally(() => {
                  setPendingToc(null);
                });
              }}
            />
          </Sidebar>
        )
      }
      rightPanel={
        panel === 'search' ? (
          <SearchPanel
            scope="book"
            query={search.query}
            onQuery={search.setQuery}
            rows={search.rows}
            searching={search.searching}
            progress={search.progress}
            active={search.active}
            onSelect={(row) => {
              const hit = search.find(row.id);
              if (!hit) return;
              search.setActive(row.id);
              void jump({ spine: hit.spine, path: hit.anchor.start.path, offset: hit.anchor.start.offset });
            }}
            onClose={() => {
              closePanel();
              search.setQuery('');
            }}
          />
        ) : panel === 'notes' ? (
          <NotesPanel
            title={book.title}
            author={book.author}
            highlights={highlights}
            bookmarks={bookmarks}
            onOpenHighlight={(mark) => {
              if (mark.anchor.kind !== 'epub') return;
              void jump({
                spine: mark.anchor.spine,
                path: mark.anchor.start.path,
                offset: mark.anchor.start.offset,
              });
            }}
            onOpenBookmark={(mark) => {
              if (mark.location.kind === 'epub') void jump(targetOf(mark.location));
            }}
            onRemoveHighlight={(markId) => {
              useBooksStore.getState().removeHighlight(id, markId);
            }}
            onRemoveBookmark={(markId) => {
              useBooksStore.getState().removeBookmark(id, markId);
            }}
            onClose={closePanel}
          />
        ) : null
      }
      bottom={
        <>
          {history.length > 0 && (
            <button
              type="button"
              className={chrome.returnButton}
              title="Return to where you were (⌥[)"
              onClick={goBack}
            >
              <Undo2 size={13} />
              Return
            </button>
          )}
          <span className={chrome.stat}>{Math.round(progress * 100)}%</span>
          <Scrubber
            value={progress}
            tip={tipFor}
            onSeek={(fraction) => {
              const position = book.positionAt(fraction);
              void jump({ spine: position.spine, fraction: position.fraction });
            }}
          />
          {place && (
            <span className={chrome.statDim}>
              {place.pagesLeft === 0
                ? 'Last page in chapter'
                : `${String(place.pagesLeft)} ${place.pagesLeft === 1 ? 'page' : 'pages'} left in chapter`}
              {'  ·  '}
              {timeLeft(book, place.progress)}
            </span>
          )}
        </>
      }
      dock={aloud.playing ? <ReadAloudDock aloud={aloud} language={book.language} /> : undefined}
    >
      <div
        ref={host}
        style={{ position: 'absolute', inset: 0 }}
        onClick={(event) => {
          if (event.target !== event.currentTarget) return;
          const box = event.currentTarget.getBoundingClientRect();
          stageClick((event.clientX - box.left) / Math.max(1, box.width));
        }}
        onWheel={(event) => {
          if (view.current?.mode === 'paged') onWheel(event.nativeEvent);
        }}
      />
      {!ready && (
        <div className={styles.loading} aria-busy="true">
          {showLoading && <Spinner size={20} />}
        </div>
      )}
      {showNavigating && ready && (
        <div className={styles.stageSpinner}>
          <Spinner size={15} />
        </div>
      )}
      {chapterError && (
        <div className={styles.loading}>
          <MessageScreen
            title={chapterError.title}
            message={chapterError.message}
            action={{
              label: 'Next chapter',
              onClick: () => {
                const spine = book.neighbour(place?.location.spine ?? 0, 1);
                if (spine !== null) void go({ spine });
              },
            }}
            secondary={{ label: 'Back to Library', onClick: leave }}
          />
        </div>
      )}
      {selected && !editing && (
        <SelectionBar
          rect={selected.rect}
          stageWidth={stageWidth}
          color={selected.highlight?.color}
          onColor={(color) => {
            if (selected.highlight) {
              useBooksStore.getState().updateHighlight(id, selected.highlight.id, { color });
            } else addHighlight(selected, color);
            setSelected(null);
          }}
          onNote={() => {
            setEditing(selected);
            setSelected(null);
          }}
          onCopy={() => {
            void navigator.clipboard.writeText(selected.range.toString());
            setSelected(null);
          }}
          onRemove={
            selected.highlight
              ? () => {
                  if (selected.highlight) useBooksStore.getState().removeHighlight(id, selected.highlight.id);
                  setSelected(null);
                }
              : undefined
          }
        />
      )}
      {editing && (
        <NoteEditor
          rect={editing.rect}
          stageWidth={stageWidth}
          initial={editing.highlight?.note ?? ''}
          onCancel={() => {
            setEditing(null);
          }}
          onSave={(note) => {
            if (editing.highlight) useBooksStore.getState().updateHighlight(id, editing.highlight.id, { note });
            else addHighlight(editing, 'yellow', note);
            setEditing(null);
          }}
        />
      )}
      {footnote && (
        <FootnotePopover
          note={footnote}
          stageWidth={stageWidth}
          onClose={() => {
            setFootnote(null);
          }}
          onGo={() => {
            setFootnote(null);
            void jump({ spine: footnote.spine, fragment: footnote.fragment });
          }}
        />
      )}
      {appearance && <AppearancePopover fixedLayout={book.info.fixedLayout} />}
    </ReaderFrame>
  );
}
