/**
 * Which part of a PDF is on screen: scale, layout, the page being read, and
 * every way of moving around. The place is a page and a fraction down it, so
 * it survives any change of zoom, rotation, layout or window size.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { usePrefs, type PdfMode } from '../../shared/prefs';
import { useBooksStore } from '../../shared/store';
import type { PdfZoom } from '../../shared/types';

import type { PdfTarget } from './dest';
import {
  buildLayout,
  clampScale,
  fitScale,
  PAD_BOTTOM,
  PAD_TOP,
  rowAt,
  rowOfPage,
  type PageSize,
  type PdfLayout,
  type Row,
} from './layout';
import type { PdfBook } from './open';

/** The line a place is measured at: just under the top bar. */
const READ_LINE = 52;
const SIZE_BATCH = 30;
const SAVE_DELAY = 300;
const AUTO_LIMIT = 1.5;
/** How far a wheel has to go at the edge of a page before it turns. */
const WHEEL_TURN = 36;
/** How long the wheel has to rest before another turn, as a trackpad keeps coasting. */
const WHEEL_REST = 110;
const WHEEL_MAX_WAIT = 800;

export interface ShownRow {
  row: Row;
  top: number;
  hidden: boolean;
}

interface Latest {
  layout: PdfLayout;
  mode: PdfMode;
  page: number;
  stageHeight: number;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

const topOf = (row: Row, mode: PdfMode, stageHeight: number) =>
  mode === 'continuous' ? row.top : Math.max(PAD_TOP, (stageHeight - row.height) / 2);

function offsetOf({ layout, mode, stageHeight }: Latest, page: number, y: number): number {
  const row = layout.rows[rowOfPage(layout.rows, page)];
  if (!row || y <= 0) {
    if (mode !== 'continuous' || !row || row.index === 0) return 0;
  }
  const top = topOf(row, mode, stageHeight);
  if (mode !== 'continuous' && top + row.height + PAD_BOTTOM <= stageHeight) return 0;
  return Math.max(0, top + y * row.height - READ_LINE);
}

function progressOf({ layout, page }: Latest): number {
  const { rows } = layout;
  return rows.length > 1 ? rowOfPage(rows, page) / (rows.length - 1) : 1;
}

export function usePdfViewport(id: string, book: PdfBook) {
  const mode = usePrefs((prefs) => prefs.pdfMode);
  const scroller = useRef<HTMLDivElement>(null);
  const [start] = useState(() => {
    const saved = useBooksStore.getState().books[id];
    const location = saved?.location?.kind === 'pdf' ? saved.location : null;
    return {
      page: Math.max(1, Math.min(book.pageCount, location?.page ?? 1)),
      y: location?.y ?? 0,
      rotation: saved?.pdfView?.rotation ?? 0,
      zoom: saved?.pdfView?.zoom ?? { fit: 'auto' as const },
    };
  });
  const [page, setPage] = useState(start.page);
  const [rotation, setRotation] = useState(start.rotation);
  const [zoom, setZoom] = useState<PdfZoom>(start.zoom);
  const [stage, setStage] = useState<PageSize>({ width: 0, height: 0 });
  const [sizes, setSizes] = useState<PageSize[]>(() =>
    Array.from({ length: book.pageCount }, () => book.firstSize),
  );

  const scale = useMemo(() => {
    if (zoom.fit === 'custom') return zoom.scale;
    if (zoom.fit === 'width') return fitScale(sizes, mode, rotation, stage, 'width');
    if (zoom.fit === 'page' || mode !== 'continuous') return fitScale(sizes, mode, rotation, stage, 'page');
    return Math.min(AUTO_LIMIT, fitScale(sizes, mode, rotation, stage, 'width'));
  }, [mode, rotation, sizes, stage, zoom]);

  const layout = useMemo(
    () => buildLayout(sizes, mode, rotation, scale, stage.width),
    [mode, rotation, scale, sizes, stage.width],
  );
  const rowIndex = useMemo(() => rowOfPage(layout.rows, page), [layout, page]);

  const shown = useMemo<ShownRow[]>(() => {
    const { rows } = layout;
    const current = rows[rowIndex];
    if (!current || stage.width === 0) return [];
    if (mode === 'continuous') {
      const from = rowAt(rows, current.top - stage.height);
      const to = rowAt(rows, current.top + current.height + stage.height * 2);
      return rows.slice(from, to + 1).map((row) => ({ row, top: row.top, hidden: false }));
    }
    // Next door pages are drawn ahead and kept out of sight, so a turn is instant.
    const list: ShownRow[] = [];
    for (const index of [rowIndex - 1, rowIndex, rowIndex + 1]) {
      const row = rows[index];
      if (row) list.push({ row, top: topOf(row, mode, stage.height), hidden: index !== rowIndex });
    }
    return list;
  }, [layout, mode, rowIndex, stage]);

  const contentHeight = useMemo(() => {
    const current = layout.rows[rowIndex];
    if (mode === 'continuous' || !current) return layout.height;
    return Math.max(stage.height, topOf(current, mode, stage.height) + current.height + PAD_BOTTOM);
  }, [layout, mode, rowIndex, stage.height]);

  const y = useRef(start.y);
  const moved = useRef(false);
  /** The offset last set from here, so the scroll it causes isn't taken for the reader's. */
  const applied = useRef(-1);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const frame = useRef(0);
  const latest = useRef<Latest>({ layout, mode, page, stageHeight: stage.height });
  useLayoutEffect(() => {
    latest.current = { layout, mode, page, stageHeight: stage.height };
  });

  const save = useCallback(() => {
    clearTimeout(saveTimer.current);
    if (!moved.current) return;
    const now = latest.current;
    useBooksStore.getState().setLocation(id, { kind: 'pdf', page: now.page, y: y.current }, progressOf(now));
  }, [id]);

  const saveSoon = useCallback(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(save, SAVE_DELAY);
  }, [save]);

  useEffect(
    () => () => {
      save();
      cancelAnimationFrame(frame.current);
    },
    [save],
  );

  // Keep the place through any change of layout, and show the top of a page that's turned to.
  const turnedTo = mode === 'continuous' ? 0 : page;
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element || stage.width === 0) return;
    const now = latest.current;
    element.scrollTop = offsetOf(now, now.page, y.current);
    applied.current = element.scrollTop;
    element.scrollLeft = Math.max(0, (element.scrollWidth - element.clientWidth) / 2);
  }, [layout, stage.height, stage.width, turnedTo]);

  useEffect(() => {
    useBooksStore.getState().setPdfView(id, { rotation, zoom });
  }, [id, rotation, zoom]);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setStage({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Real page sizes arrive in the background. Most PDFs are one size, so nothing changes.
  useEffect(() => {
    let stopped = false;
    const run = async () => {
      const all = Array.from({ length: book.pageCount }, () => book.firstSize);
      for (let from = 1; from <= book.pageCount; from += SIZE_BATCH) {
        const numbers = Array.from({ length: Math.min(SIZE_BATCH, book.pageCount - from + 1) }, (_, at) => from + at);
        const found = await Promise.all(
          numbers.map(async (number) => {
            const { width, height } = (await book.doc.getPage(number)).getViewport({ scale: 1 });
            return { width, height };
          }),
        );
        if (stopped) return;
        let changed = false;
        for (const [at, size] of found.entries()) {
          const index = from + at - 1;
          const known = all[index];
          if (known && (known.width !== size.width || known.height !== size.height)) {
            all[index] = size;
            changed = true;
          }
        }
        if (changed) setSizes([...all]);
      }
    };
    void run().catch(() => undefined);
    return () => {
      stopped = true;
    };
  }, [book]);

  const measure = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    if (Math.abs(element.scrollTop - applied.current) < 1) return;
    applied.current = -1;
    moved.current = true;
    const now = latest.current;
    const line = element.scrollTop + READ_LINE;
    const { rows } = now.layout;
    if (now.mode === 'continuous') {
      const row = rows[rowAt(rows, line)];
      if (!row) return;
      y.current = clamp01((line - row.top) / row.height);
      const first = row.slots[0]?.page;
      if (first && first !== now.page) setPage(first);
    } else {
      const row = rows[rowOfPage(rows, now.page)];
      if (row) y.current = clamp01((line - topOf(row, now.mode, now.stageHeight)) / row.height);
    }
    saveSoon();
  }, [saveSoon]);

  const onScroll = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      measure();
    });
  }, [measure]);

  const go = useCallback(
    (target: PdfTarget) => {
      moved.current = true;
      y.current = target.y;
      latest.current = { ...latest.current, page: target.page };
      setPage(target.page);
      const element = scroller.current;
      if (element && latest.current.mode === 'continuous') {
        element.scrollTop = offsetOf(latest.current, target.page, target.y);
        applied.current = element.scrollTop;
      }
      saveSoon();
    },
    [saveSoon],
  );

  /** To the next or previous row of pages; false at either end of the document. */
  const turn = useCallback(
    (direction: 1 | -1, atEnd = false): boolean => {
      const { rows } = latest.current.layout;
      const next = rows[rowOfPage(rows, latest.current.page) + direction];
      const first = next?.slots[0]?.page;
      if (!first) return false;
      go({ page: first, y: atEnd ? 1 : 0 });
      return true;
    },
    [go],
  );

  /** A screenful on: within a page that's too big to fit, otherwise to the next page. */
  const screen = useCallback(
    (direction: 1 | -1) => {
      const element = scroller.current;
      if (!element) return;
      const room =
        direction > 0 ? element.scrollHeight - element.clientHeight - element.scrollTop : element.scrollTop;
      if (latest.current.mode !== 'continuous' && room < 8) {
        turn(direction, direction < 0);
        return;
      }
      element.scrollBy({ top: direction * (element.clientHeight - 96), behavior: 'smooth' });
    },
    [turn],
  );

  const nudge = useCallback(
    (direction: 1 | -1) => {
      const element = scroller.current;
      if (!element) return;
      const room =
        direction > 0 ? element.scrollHeight - element.clientHeight - element.scrollTop : element.scrollTop;
      if (latest.current.mode !== 'continuous' && room < 8) turn(direction, direction < 0);
      else element.scrollBy({ top: direction * 90, behavior: 'smooth' });
    },
    [turn],
  );

  const zoomBy = useCallback(
    (factor: number) => {
      setZoom((current) => ({
        fit: 'custom',
        scale: clampScale((current.fit === 'custom' ? current.scale : scale) * factor),
      }));
    },
    [scale],
  );
  const zoomByNow = useRef(zoomBy);
  useEffect(() => {
    zoomByNow.current = zoomBy;
  }, [zoomBy]);

  // Pinching zooms, and in the paged modes a wheel at a page's edge turns it. Pinching has to be
  // stopped from zooming the browser, which takes a listener that isn't passive.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    let pushed = 0;
    let lastEvent = 0;
    let turnedAt = 0;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        zoomByNow.current(Math.exp(-event.deltaY * 0.01));
        return;
      }
      if (latest.current.mode === 'continuous') return;
      const now = event.timeStamp;
      const quiet = now - lastEvent > WHEEL_REST;
      lastEvent = now;
      if (turnedAt && !quiet && now - turnedAt < WHEEL_MAX_WAIT) return;
      turnedAt = 0;
      const sideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const delta = sideways ? event.deltaX : event.deltaY;
      const atEdge = sideways
        ? element.scrollWidth <= element.clientWidth + 1
        : delta > 0
          ? element.scrollTop + element.clientHeight >= element.scrollHeight - 1
          : element.scrollTop <= 1;
      if (!atEdge) {
        pushed = 0;
        return;
      }
      if (quiet || Math.sign(delta) !== Math.sign(pushed)) pushed = 0;
      pushed += delta;
      if (Math.abs(pushed) < WHEEL_TURN) return;
      const direction = pushed > 0 ? 1 : -1;
      pushed = 0;
      if (turn(direction, direction < 0 && !sideways)) turnedAt = now;
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
    };
  }, [turn]);

  const whereNow = useCallback((): PdfTarget => ({ page: latest.current.page, y: y.current }), []);

  return {
    scroller,
    onScroll,
    page,
    rotation,
    setRotation,
    zoom,
    setZoom,
    zoomBy,
    scale,
    layout,
    rowIndex,
    shown,
    contentHeight,
    progress: progressOf({ layout, mode, page, stageHeight: stage.height }),
    sizes,
    go,
    turn,
    screen,
    nudge,
    whereNow,
  };
}
