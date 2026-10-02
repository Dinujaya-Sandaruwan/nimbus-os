import { useEffect, useRef, useState } from 'react';

import type { PDFDocumentProxy, PDFPageProxy } from '@/lib/pdf';

import styles from './Viewer.module.css';
import { fitWidthScale } from './zoom';
import type { Zoom } from './ImageView';

interface PageSize {
  width: number;
  height: number;
}

/** Renders one page into a canvas at the given scale, sharp on HiDPI screens. */
function usePageCanvas(page: PDFPageProxy | null, scale: number, visible: boolean) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!page || !canvas || !visible) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale: scale * ratio });
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const task = page.render({ canvas, viewport });
    task.promise.catch(() => undefined);
    return () => task.cancel();
  }, [page, scale, visible]);
  return canvasRef;
}

/** Tracks whether an element is on (or near) screen. */
function useNearScreen(root: HTMLElement | null, margin: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || !root) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setNear(entry.isIntersecting);
      },
      { root, rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [root, margin]);
  return [ref, near] as const;
}

function Page({
  doc,
  number,
  size,
  scale,
  root,
}: {
  doc: PDFDocumentProxy;
  number: number;
  size: PageSize;
  scale: number;
  root: HTMLElement | null;
}) {
  const [ref, near] = useNearScreen(root, '800px 0px');
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  useEffect(() => {
    if (!near || page) return;
    let cancelled = false;
    void doc.getPage(number).then((p) => !cancelled && setPage(p));
    return () => {
      cancelled = true;
    };
  }, [near, page, doc, number]);
  const canvasRef = usePageCanvas(page, scale, near);
  return (
    <div
      ref={ref}
      className={styles.page}
      data-page={number}
      style={{ width: size.width * scale, height: size.height * scale }}
    >
      <canvas ref={canvasRef} aria-label={`Page ${number}`} />
    </div>
  );
}

function Thumbnail({
  doc,
  number,
  size,
  active,
  root,
  onSelect,
}: {
  doc: PDFDocumentProxy;
  number: number;
  size: PageSize;
  active: boolean;
  root: HTMLElement | null;
  onSelect: () => void;
}) {
  const scale = 104 / size.width;
  const [ref, near] = useNearScreen(root, '400px 0px');
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  useEffect(() => {
    if (!near || page) return;
    let cancelled = false;
    void doc.getPage(number).then((p) => !cancelled && setPage(p));
    return () => {
      cancelled = true;
    };
  }, [near, page, doc, number]);
  const canvasRef = usePageCanvas(page, scale, near);
  return (
    <button
      type="button"
      className={styles.thumbnail}
      aria-current={active || undefined}
      aria-label={`Page ${number}`}
      onClick={onSelect}
    >
      <div ref={ref} style={{ width: size.width * scale, height: size.height * scale }}>
        <canvas ref={canvasRef} />
      </div>
      <span>{number}</span>
    </button>
  );
}

interface PdfViewProps {
  doc: PDFDocumentProxy;
  zoom: Zoom;
  showThumbnails: boolean;
  /** Changing this scrolls to `goTo.page`. */
  goTo: { page: number; token: number };
  onMeasure: (scale: number) => void;
  onPageChange: (page: number) => void;
}

export function PdfView({
  doc,
  zoom,
  showThumbnails,
  goTo,
  onMeasure,
  onPageChange,
}: PdfViewProps) {
  const [sizes, setSizes] = useState<PageSize[]>([]);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [sidebar, setSidebar] = useState<HTMLDivElement | null>(null);
  const [viewWidth, setViewWidth] = useState(0);
  const [current, setCurrent] = useState(1);

  // Page sizes up front, so the document has its full height before any
  // page is drawn and scrolling is stable.
  useEffect(() => {
    const run = { cancelled: false };
    void (async () => {
      const result: PageSize[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const viewport = (await doc.getPage(i)).getViewport({ scale: 1 });
        result.push({ width: viewport.width, height: viewport.height });
      }
      if (!run.cancelled) setSizes(result);
    })();
    return () => {
      run.cancelled = true;
    };
  }, [doc]);

  useEffect(() => {
    if (!scroller) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setViewWidth(entry.contentRect.width);
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scroller]);

  const widest = Math.max(1, ...sizes.map((s) => s.width));
  const scale = zoom.mode === 'fit' ? fitWidthScale(widest, viewWidth) : zoom.scale;

  useEffect(() => {
    if (sizes.length) onMeasure(scale);
  }, [scale, sizes.length, onMeasure]);

  // The page nearest the top of the view is the current one.
  useEffect(() => {
    if (!scroller) return;
    const onScroll = () => {
      const top = scroller.getBoundingClientRect().top;
      let best = 1;
      for (const element of scroller.querySelectorAll<HTMLElement>('[data-page]')) {
        if (element.getBoundingClientRect().top - top <= scroller.clientHeight / 3) {
          best = Number(element.dataset.page);
        }
      }
      setCurrent(best);
      onPageChange(best);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [scroller, onPageChange]);

  useEffect(() => {
    if (!scroller || !goTo.token) return;
    scroller.querySelector(`[data-page="${goTo.page}"]`)?.scrollIntoView({ block: 'start' });
  }, [goTo, scroller]);

  // Keep the current thumbnail in view.
  useEffect(() => {
    sidebar?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current, sidebar]);

  return (
    <div className={styles.pdf}>
      {showThumbnails && (
        <div ref={setSidebar} className={styles.thumbnails} aria-label="Pages">
          {sizes.map((size, index) => (
            <Thumbnail
              key={index}
              doc={doc}
              number={index + 1}
              size={size}
              active={current === index + 1}
              root={sidebar}
              onSelect={() =>
                scroller
                  ?.querySelector(`[data-page="${index + 1}"]`)
                  ?.scrollIntoView({ block: 'start' })
              }
            />
          ))}
        </div>
      )}
      <div ref={setScroller} className={styles.pages} tabIndex={0}>
        {sizes.map((size, index) => (
          <Page
            key={index}
            doc={doc}
            number={index + 1}
            size={size}
            scale={scale}
            root={scroller}
          />
        ))}
      </div>
    </div>
  );
}
