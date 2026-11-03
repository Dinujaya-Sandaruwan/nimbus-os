/** An open PDF: its pages and everything around them. */
import { Bookmark, Focus, NotebookPen, PanelLeft, Search, SlidersHorizontal } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { openUrl } from '@/system/open';

import chrome from '../../shared/chrome.module.css';
import { usePrefs, type PdfMode } from '../../shared/prefs';
import { NotesPanel } from '../../shared/reader/NotesPanel';
import { ContentsList, SearchPanel, Sidebar, type OutlineRow } from '../../shared/reader/panels';
import { NoteEditor, SelectionBar } from '../../shared/reader/popovers';
import { ReaderFrame } from '../../shared/reader/ReaderFrame';
import { useChromeFade, useKeepFocus } from '../../shared/reader/useChrome';
import { useReaderTheme } from '../../shared/reader/useReaderTheme';
import { useBookState, useBooksStore } from '../../shared/store';
import { newId, type Highlight, type HighlightColor } from '../../shared/types';
import { IconButton, Segmented } from '../../shared/ui';

import { loadOutline, resolveDest, sectionAt, type OutlineEntry, type PdfTarget } from './dest';
import type { PdfBook } from './open';
import { PageTexts } from './pageText';
import { PdfBottomBar } from './PdfBottomBar';
import { PdfPage, type PageLink } from './PdfPage';
import styles from './pdf.module.css';
import { pageExcerpt } from './textMatch';
import { Thumbnails } from './Thumbnails';
import { ViewPopover } from './ViewPopover';
import { usePdfMenus } from './usePdfMenus';
import { usePdfSearch, type PdfHit } from './usePdfSearch';
import { usePdfSelection, type PdfSelected } from './usePdfSelection';
import { usePdfViewport } from './usePdfViewport';

type Panel = 'pages' | 'search' | 'notes';
type PagesTab = 'pages' | 'outline';

const NO_HIGHLIGHTS: Highlight[] = [];
const NO_HITS: PdfHit[] = [];

function groupByPage<T>(items: T[], pageOf: (item: T) => number | null): Map<number, T[]> {
  const groups = new Map<number, T[]>();
  for (const item of items) {
    const page = pageOf(item);
    if (page === null) continue;
    const group = groups.get(page);
    if (group) group.push(item);
    else groups.set(page, [item]);
  }
  return groups;
}

export function PdfReader({ id, book, onClose }: { id: string; book: PdfBook; onClose: () => void }) {
  const win = useWindow();
  const baseTheme = useReaderTheme();
  // White pages need something behind them to read as pages.
  const theme = useMemo(
    () =>
      baseTheme.dark
        ? baseTheme
        : { ...baseTheme, background: `color-mix(in srgb, ${baseTheme.background} 92%, #000)` },
    [baseTheme],
  );
  const state = useBookState(id);
  const { highlights, bookmarks, finished } = state;
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);

  const [panel, setPanel] = useState<Panel | null>(null);
  const [pagesTab, setPagesTab] = useState<PagesTab>('pages');
  const [viewOpen, setViewOpen] = useState(false);
  const [editing, setEditing] = useState<PdfSelected | null>(null);
  const [history, setHistory] = useState<PdfTarget[]>([]);
  const [outline, setOutline] = useState<OutlineEntry[]>([]);
  const [stageWidth, setStageWidth] = useState(800);
  const [texts] = useState(() => new PageTexts(book.doc));

  const mode = usePrefs((prefs) => prefs.pdfMode);
  const dark = usePrefs((prefs) => prefs.pdfDark);
  const setPrefs = usePrefs((prefs) => prefs.set);

  const view = usePdfViewport(id, book);
  const { scroller, page, rotation, go, turn, screen, nudge, whereNow, zoomBy, setZoom, setRotation } = view;
  const search = usePdfSearch(texts, book.pageCount);

  const closePopovers = useCallback(() => {
    setEditing(null);
    setViewOpen(false);
  }, []);
  const selection = usePdfSelection(scroller, rotation, highlights, closePopovers);
  const { selected, setSelected } = selection;

  const hold = panel !== null || viewOpen || selected !== null || editing !== null;
  const { shown, focus, poke, toggle, toggleFocus } = useChromeFade(hold);
  useKeepFocus(root, win.focused);

  useEffect(() => {
    useBooksStore.getState().markOpened(id);
  }, [id]);

  useEffect(() => {
    win.setTitle(book.title);
  }, [book, win]);

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadOutline(book.doc).then((entries) => {
      if (!cancelled) setOutline(entries);
    });
    return () => {
      cancelled = true;
    };
  }, [book]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setStageWidth(element.clientWidth);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [scroller]);

  /** Goes somewhere you might want to come back from. */
  const jump = useCallback(
    (target: PdfTarget) => {
      const from = whereNow();
      setHistory((all) => [...all.slice(-19), from]);
      poke(true);
      go(target);
    },
    [go, poke, whereNow],
  );

  const goBack = () => {
    const previous = history.at(-1);
    if (!previous) return;
    setHistory(history.slice(0, -1));
    go(previous);
  };

  const onLink = useCallback(
    (link: PageLink) => {
      if (link.url) {
        if (/^https?:/i.test(link.url)) openUrl(link.url);
        return;
      }
      void resolveDest(book.doc, link.dest).then((target) => {
        if (target) jump(target);
      });
    },
    [book, jump],
  );

  const rotate = useCallback(
    (step: 90 | -90) => {
      setRotation((value) => (value + step + 360) % 360);
    },
    [setRotation],
  );
  const onFit = useCallback(
    (fit: 'width' | 'page') => {
      setZoom({ fit });
    },
    [setZoom],
  );
  const toggleDark = useCallback(() => {
    const prefs = usePrefs.getState();
    prefs.set({ pdfDark: !prefs.pdfDark });
  }, []);
  const setMode = useCallback(
    (pdfMode: PdfMode) => {
      setPrefs({ pdfMode });
    },
    [setPrefs],
  );
  const openPanel = useCallback((name: Panel) => {
    setPanel(name);
  }, []);
  const onFinished = useCallback(() => {
    useBooksStore.getState().setFinished(id, !finished);
  }, [finished, id]);

  usePdfMenus({
    windowId: win.id,
    finished,
    mode,
    dark,
    onClose,
    onPanel: openPanel,
    onFinished,
    onMode: setMode,
    onZoomBy: zoomBy,
    onFit,
    onRotate: rotate,
    onDark: toggleDark,
    onFocus: toggleFocus,
  });

  const count = book.pageCount;
  const progressOfPage = useCallback((at: number) => (count > 1 ? (at - 1) / (count - 1) : 1), [count]);

  // Any page in view counts as bookmarked if its row holds one, as two can show side by side.
  const rowPages = useMemo(
    () => view.layout.rows[view.rowIndex]?.slots.map((slot) => slot.page) ?? [page],
    [page, view.layout, view.rowIndex],
  );
  const hereMark = bookmarks.find((mark) => mark.location.kind === 'pdf' && rowPages.includes(mark.location.page));

  const toggleBookmark = () => {
    const store = useBooksStore.getState();
    if (hereMark) {
      store.removeBookmark(id, hereMark.id);
      return;
    }
    const where = whereNow();
    const addTo = (excerpt: string) => {
      store.addBookmark(id, {
        id: newId(),
        location: { kind: 'pdf', page: where.page, y: where.y },
        label: `Page ${String(where.page)}`,
        excerpt,
        progress: progressOfPage(where.page),
        createdAt: Date.now(),
      });
    };
    void texts.get(where.page).then(
      (text) => {
        addTo(pageExcerpt(text.runs));
      },
      () => {
        addTo('');
      },
    );
  };

  const addHighlight = (item: PdfSelected, color: HighlightColor, note = '') => {
    const store = useBooksStore.getState();
    for (const part of item.parts) {
      store.addHighlight(id, {
        id: newId(),
        anchor: { kind: 'pdf', page: part.page, rects: part.rects },
        color,
        text: part.text,
        note,
        label: `Page ${String(part.page)}`,
        progress: progressOfPage(part.page),
        createdAt: Date.now(),
      });
    }
    window.getSelection()?.removeAllRanges();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (/^(input|textarea|select)$/i.test(target.tagName)) return;
    const { key, code } = event;
    const plain = !event.altKey && !event.metaKey && !event.ctrlKey;
    const lastPage = book.pageCount;
    let handled = true;
    if (event.altKey && code === 'BracketLeft') goBack();
    else if (event.altKey && code === 'KeyF') setPanel('search');
    else if (!plain) handled = false;
    else if (key === 'ArrowRight') turn(1);
    else if (key === 'ArrowLeft') turn(-1);
    else if (key === 'ArrowDown') nudge(1);
    else if (key === 'ArrowUp') nudge(-1);
    else if (key === 'PageDown' || (key === ' ' && !event.shiftKey)) screen(1);
    else if (key === 'PageUp' || (key === ' ' && event.shiftKey)) screen(-1);
    else if (key === 'Home') jump({ page: 1, y: 0 });
    else if (key === 'End') jump({ page: lastPage, y: 0 });
    else if (key === '+' || key === '=') zoomBy(1.2);
    else if (key === '-') zoomBy(1 / 1.2);
    else if (key === '0') setZoom({ fit: 'auto' });
    else if (key === 'r') rotate(90);
    else if (key === 'R') rotate(-90);
    else if (key === 'd') toggleDark();
    else if (key === 't') setPanel(panel === 'pages' ? null : 'pages');
    else if (key === '/') setPanel('search');
    else if (key === 'n') setPanel(panel === 'notes' ? null : 'notes');
    else if (key === 'b') toggleBookmark();
    else if (key === 'f') toggleFocus();
    else if (key === 'l') onClose();
    else if (key === 'g') {
      poke(true);
      field.current?.focus();
    } else if (key === 'Escape') {
      if (selected || editing || viewOpen) {
        setSelected(null);
        closePopovers();
      } else if (panel) setPanel(null);
      else if (focus) toggleFocus();
      else onClose();
    } else handled = false;
    if (handled) event.preventDefault();
  };

  const onStageClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button')) return;
    if (selection.claimClick(event)) return;
    const box = event.currentTarget.getBoundingClientRect();
    const at = (event.clientX - box.left) / Math.max(1, box.width);
    if (mode !== 'continuous' && at < 0.2) turn(-1);
    else if (mode !== 'continuous' && at > 0.8) turn(1);
    else toggle();
  };

  const outlineRows = useMemo<OutlineRow[]>(
    () => outline.map((entry) => ({ id: entry.id, label: entry.label, depth: entry.depth })),
    [outline],
  );
  const section = useMemo(() => sectionAt(outline, page), [outline, page]);

  const tipFor = useCallback(
    (fraction: number) => {
      const at = Math.round(fraction * (count - 1)) + 1;
      const label = sectionAt(outline, at)?.label;
      return label ? `Page ${String(at)}  ${label}` : `Page ${String(at)}`;
    },
    [count, outline],
  );

  const marksByPage = useMemo(
    () => groupByPage(highlights, (mark) => (mark.anchor.kind === 'pdf' ? mark.anchor.page : null)),
    [highlights],
  );
  const hitsByPage = useMemo(() => groupByPage(search.hits, (hit) => hit.page), [search.hits]);

  const closePanel = () => {
    setPanel(null);
  };

  return (
    <ReaderFrame
      theme={theme}
      title={book.title}
      subtitle={section?.label ?? book.author}
      chromeShown={shown}
      focusMode={focus}
      onBack={onClose}
      container={root}
      onKeyDown={onKeyDown}
      onPoke={poke}
      folio={`${String(page)} / ${String(count)}`}
      leftTools={
        <IconButton
          label="Pages and outline"
          active={panel === 'pages'}
          onClick={() => {
            setPanel(panel === 'pages' ? null : 'pages');
          }}
        >
          <PanelLeft size={16} />
        </IconButton>
      }
      rightTools={
        <>
          <IconButton
            label="Search"
            active={panel === 'search'}
            onClick={() => {
              setPanel(panel === 'search' ? null : 'search');
            }}
          >
            <Search size={15} />
          </IconButton>
          <IconButton
            label="Notes and bookmarks"
            active={panel === 'notes'}
            onClick={() => {
              setPanel(panel === 'notes' ? null : 'notes');
            }}
          >
            <NotebookPen size={15} />
          </IconButton>
          <IconButton
            label={hereMark ? 'Remove bookmark' : 'Bookmark this page'}
            active={Boolean(hereMark)}
            onClick={toggleBookmark}
          >
            <Bookmark size={15} fill={hereMark ? 'currentColor' : 'none'} />
          </IconButton>
          <span className={chrome.toolDivider} />
          <IconButton label="Focus mode" active={focus} onClick={toggleFocus}>
            <Focus size={15} />
          </IconButton>
          <IconButton
            label="View"
            active={viewOpen}
            onClick={() => {
              setViewOpen(!viewOpen);
            }}
          >
            <SlidersHorizontal size={15} />
          </IconButton>
        </>
      }
      leftPanel={
        panel === 'pages' && (
          <Sidebar
            side="left"
            title={pagesTab === 'pages' || outline.length === 0 ? 'Pages' : 'Outline'}
            onClose={closePanel}
            tabs={
              outline.length > 0 ? (
                <Segmented<PagesTab>
                  label="Show"
                  value={pagesTab}
                  onChange={setPagesTab}
                  options={[
                    { value: 'pages', label: 'Pages' },
                    { value: 'outline', label: 'Outline' },
                  ]}
                />
              ) : undefined
            }
          >
            {pagesTab === 'pages' || outline.length === 0 ? (
              <Thumbnails
                doc={book.doc}
                sizes={view.sizes}
                rotation={rotation}
                dark={dark}
                page={page}
                onSelect={(at) => {
                  jump({ page: at, y: 0 });
                }}
              />
            ) : (
              <ContentsList
                rows={outlineRows}
                current={section?.id ?? null}
                empty="This document has no outline."
                onSelect={(row) => {
                  const target = outline.find((entry) => entry.id === row)?.target;
                  if (target) jump(target);
                }}
              />
            )}
          </Sidebar>
        )
      }
      rightPanel={
        panel === 'search' ? (
          <SearchPanel
            scope="document"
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
              const top = hit.rects[0]?.[1] ?? 0;
              jump({ page: hit.page, y: Math.max(0, top - 0.1) });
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
              if (mark.anchor.kind !== 'pdf') return;
              const top = mark.anchor.rects[0]?.[1] ?? 0;
              jump({ page: mark.anchor.page, y: Math.max(0, top - 0.1) });
            }}
            onOpenBookmark={(mark) => {
              if (mark.location.kind === 'pdf') jump({ page: mark.location.page, y: mark.location.y });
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
        <PdfBottomBar
          fieldRef={field}
          page={page}
          count={count}
          progress={view.progress}
          scale={view.scale}
          zoom={view.zoom}
          canReturn={history.length > 0}
          tip={tipFor}
          onReturn={goBack}
          onPage={(at) => {
            jump({ page: at, y: 0 });
          }}
          onSeek={(fraction) => {
            jump({ page: Math.round(fraction * (count - 1)) + 1, y: 0 });
          }}
          onFieldDone={() => {
            root.current?.focus({ preventScroll: true });
          }}
          onZoomBy={zoomBy}
          onFit={onFit}
        />
      }
    >
      <div
        ref={scroller}
        className={styles.scroller}
        onScroll={() => {
          view.onScroll();
          setSelected(null);
        }}
        onPointerDown={selection.onPointerDown}
        onClick={onStageClick}
      >
        <div
          className={styles.sizer}
          style={{ height: view.contentHeight, width: view.layout.width }}
        >
          {view.shown.flatMap(({ row, top, hidden }) =>
            row.slots.map((slot) => (
              <PdfPage
                key={slot.page}
                book={book}
                slot={slot}
                top={top}
                hidden={hidden}
                scale={view.scale}
                rotation={rotation}
                dark={dark}
                highlights={marksByPage.get(slot.page) ?? NO_HIGHLIGHTS}
                hits={hitsByPage.get(slot.page) ?? NO_HITS}
                activeHit={search.active}
                onLink={onLink}
              />
            )),
          )}
        </div>
      </div>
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
            void navigator.clipboard.writeText(selected.text);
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
      {viewOpen && <ViewPopover rotation={rotation} onRotate={rotate} />}
    </ReaderFrame>
  );
}
