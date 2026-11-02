import { EditorView } from 'prosemirror-view';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';

import { docAttrs } from '../../shared/model/document';
import { colorCss } from '../../shared/model/css';
import { textWidth } from '../../shared/model/page';
import { DocumentStyles } from '../../shared/editor/DocumentStyles';
import { newScope } from '../../shared/editor/scope';
import { caretNear } from '../../shared/editor/selectAt';
import { useWriter, useWriterStore } from '../../shared/editor/store';
import { fitZoom, wheelZoom } from '../../shared/editor/zoom';
import '../../shared/editor/document.css';
import '../../shared/editor/fonts';

import { pageBorderStyle } from './pageBorder';
import { PAGE_GAP, PX_PER_PT, pagination, type NoteLayout } from './pagination';
import styles from './PrintLayout.module.css';

/**
 * The document as pages on a grey desk, as Word's Print Layout shows it:
 * one editable body over a stack of sheets, with the pagination plugin
 * pushing each page's text down onto its sheet.
 */
/** A point on the sheets, in unzoomed pixels, and where it was on screen. */
interface ZoomAnchor {
  x: number;
  y: number;
  clientX: number;
  clientY: number;
}

/** The room the desk leaves about a sheet, at 100%: its padding, and a gap below. */
const DESK_ROOM = { width: 64, height: 24 + PAGE_GAP };

/** How many screen pixels one pixel of the sheets takes up. */
const scaleOf = (el: HTMLElement) => el.getBoundingClientRect().width / el.offsetWidth;

/** What rulers measure the pages by: the desk they scroll on, and where a page's sheet is on screen. */
export interface DeskFrame {
  desk: HTMLElement;
  sheet: (index: number) => DOMRect | null;
}

export function PrintLayout({
  pageOverlay,
  notes,
  rulers,
}: {
  /** What's drawn on each sheet over the body, e.g. its header and footer. */
  pageOverlay?: (index: number, count: number) => ReactNode;
  /** How the pages make room for notes; kept the same from render to render. */
  notes?: NoteLayout;
  /**
   * Rulers about the desk, placed in the grid areas `corner`, `top` and
   * `left`, given what they measure the pages by once the desk is up.
   */
  rulers?: (frame: DeskFrame) => ReactNode;
} = {}) {
  const store = useWriterStore();
  const mount = useRef<HTMLDivElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const sheets = useRef<HTMLDivElement>(null);
  const anchor = useRef<ZoomAnchor | null>(null);
  const [scope] = useState(newScope);
  const [deskEl, setDeskEl] = useState<HTMLDivElement | null>(null);
  const deskRef = useCallback((el: HTMLDivElement | null) => {
    desk.current = el;
    setDeskEl(el);
  }, []);
  const frame = useMemo<DeskFrame | null>(
    () =>
      deskEl && {
        desk: deskEl,
        sheet: (index) =>
          deskEl.querySelector(`[data-sheet="${String(index)}"]`)?.getBoundingClientRect() ?? null,
      },
    [deskEl],
  );
  const attrs = useWriter((state) => docAttrs(state.editor.doc));
  const zoom = useWriter((state) => state.zoom);
  const zoomFit = useWriter((state) => state.zoomFit);
  const pageCount = useWriter((state) => state.pageCount);
  const storyOpen = useWriter((state) => state.storyName !== null);
  const { page, theme } = attrs;

  useLayoutEffect(() => {
    const host = mount.current;
    if (!host) return;
    const plugin = pagination((count, current) => {
      const writer = store.getState();
      if (writer.pageCount !== count || writer.currentPage !== current)
        writer.set({ pageCount: count, currentPage: current });
    }, notes);
    const base = store.getState().editor;
    const state = base.reconfigure({ plugins: [...base.plugins, plugin] });
    store.getState().set({ editor: state });
    const view = new EditorView(host, {
      state,
      dispatchTransaction: (tr) => store.getState().apply(tr),
      attributes: { class: 'w-body', spellcheck: 'false' },
    });
    store.getState().attach(view);
    view.focus();
    return () => {
      const writer = store.getState();
      writer.attach(null);
      view.destroy();
      const plugins = writer.editor.plugins.filter((candidate) => candidate !== plugin);
      writer.set({
        editor: writer.editor.reconfigure({ plugins }),
        pageCount: 1,
        currentPage: 1,
      });
    };
  }, [store, notes]);

  // Ctrl+wheel and pinching zoom about the pointer, not the browser page.
  useEffect(() => {
    const el = desk.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      const target = sheets.current;
      if (!event.ctrlKey || !target) return;
      event.preventDefault();
      const writer = store.getState();
      const zoom = wheelZoom(writer.zoom, event.deltaY, event.deltaMode);
      if (zoom === writer.zoom) return;
      const rect = target.getBoundingClientRect();
      const scale = scaleOf(target);
      anchor.current = {
        x: (event.clientX - rect.left) / scale,
        y: (event.clientY - rect.top) / scale,
        clientX: event.clientX,
        clientY: event.clientY,
      };
      writer.set({ zoom, zoomFit: null });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [store]);

  // Scrolls the point under the pointer back under it after a zoom.
  useLayoutEffect(() => {
    const point = anchor.current;
    anchor.current = null;
    const el = desk.current;
    const target = sheets.current;
    if (!point || !el || !target) return;
    const rect = target.getBoundingClientRect();
    const scale = scaleOf(target);
    el.scrollLeft += rect.left + point.x * scale - point.clientX;
    el.scrollTop += rect.top + point.y * scale - point.clientY;
  }, [zoom]);

  const pageWidth = page.width * PX_PER_PT;
  const pageHeight = page.height * PX_PER_PT;
  const pitch = pageHeight + PAGE_GAP;

  // One Page and Page Width keep the zoom fitted as the window is resized.
  useLayoutEffect(() => {
    const el = desk.current;
    if (!el || !zoomFit) return;
    const sheet = { width: pageWidth + DESK_ROOM.width, height: pageHeight + DESK_ROOM.height };
    const fit = () => {
      const zoom = fitZoom(zoomFit, { width: el.clientWidth, height: el.clientHeight }, sheet);
      if (zoom !== store.getState().zoom) store.getState().set({ zoom });
    };
    fit();
    // One Page shows the page with the cursor on it from its top.
    const frame = requestAnimationFrame(() => {
      const { zoom, currentPage } = store.getState();
      el.scrollLeft = 0;
      if (zoomFit === 'page') el.scrollTop = (currentPage - 1) * pitch * zoom;
    });
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [store, zoomFit, pageWidth, pageHeight, pitch]);
  const background = colorCss(attrs.background ?? undefined) ?? '#fff';
  const border = pageBorderStyle(page.borders);

  // A press outside the text still lands the cursor, so typing never goes nowhere.
  const pressOutsideText = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const { view, storyName } = store.getState();
    if (event.button !== 0 || storyName !== null || !view) return;
    if (target.closest('[contenteditable], button, a, input, [role="button"]')) return;
    // The desk's own scroll bars take their presses.
    const desk = event.currentTarget;
    const rect = desk.getBoundingClientRect();
    if (event.clientX >= rect.left + desk.clientWidth) return;
    if (event.clientY >= rect.top + desk.clientHeight) return;
    event.preventDefault();
    caretNear(view, event.clientX, event.clientY, event.shiftKey);
  };

  return (
    <div className={styles.frame}>
      {frame && rulers?.(frame)}
      <div ref={deskRef} className={styles.desk} onMouseDown={pressOutsideText}>
        <DocumentStyles scope={scope} styles={attrs.styles} theme={theme} />
        <div className={styles.pages} style={{ zoom }}>
          <div
            ref={sheets}
            data-sheets
            className={`${styles.sheets} ${scope}`}
            lang={attrs.settings.lang}
            style={{
              width: `${page.width}pt`,
              height: pageCount * pitch - PAGE_GAP,
              hyphens: attrs.settings.hyphenation ? 'auto' : 'manual',
            }}
            data-story-open={storyOpen || undefined}
            onDoubleClick={(event) => {
              // Double-clicking the body leaves a header or footer, as in Word.
              if (storyOpen && !(event.target as HTMLElement).closest('[data-story-zone]'))
                store.getState().set({ storyName: null });
            }}
          >
            {Array.from({ length: pageCount }, (_, index) => (
              <div
                key={index}
                data-sheet={index}
                className={styles.page}
                style={{ top: index * pitch, height: pageHeight, background }}
              >
                {border && <div className={styles.border} style={border} />}
                {pageOverlay?.(index, pageCount)}
              </div>
            ))}
            <div
              className={styles.body}
              style={{
                top: `${page.margins.top}pt`,
                left: `${page.margins.left + page.margins.gutter}pt`,
                width: `${textWidth(page)}pt`,
              }}
            >
              <div ref={mount} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
