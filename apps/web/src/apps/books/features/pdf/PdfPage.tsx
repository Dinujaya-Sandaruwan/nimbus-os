/** One page of a PDF: the drawing, the marks on it, its text to select and its links. */
import { memo, useEffect, useMemo, useRef, useState } from 'react';

import type { PDFPageProxy } from '@/lib/pdf';

import { HIGHLIGHT_HEX } from '../../shared/themes';
import type { Highlight } from '../../shared/types';
import { Spinner } from '../../shared/ui';
import { useDelayed } from '../../shared/usePending';

import type { Slot } from './layout';
import type { PdfBook } from './open';
import styles from './pdf.module.css';
import { rotateRect, type Rect } from './rects';
import type { PdfHit } from './usePdfSearch';

export interface PageLink {
  id: string;
  rect: Rect;
  url: string | null;
  dest: unknown;
}

/** Quick enough not to be noticed, and long enough that pages flown past aren't drawn. */
const FIRST_DRAW_DELAY = 40;
const REDRAW_DELAY = 130;
const TEXT_DELAY = 90;
const MAX_CANVAS_AREA = 16_000_000;

function drawRatio(width: number, height: number): number {
  const wanted = Math.min(window.devicePixelRatio || 1, 2);
  return Math.min(wanted, Math.sqrt(MAX_CANVAS_AREA / Math.max(1, width * height)));
}

const percent = (fraction: number) => `${String(fraction * 100)}%`;

function rectStyle(rect: Rect, rotation: number): React.CSSProperties {
  const [left, top, width, height] = rotateRect(rect, rotation);
  return { left: percent(left), top: percent(top), width: percent(width), height: percent(height) };
}

function useLinks(page: PDFPageProxy | null, rotation: number): PageLink[] {
  const [links, setLinks] = useState<PageLink[]>([]);
  useEffect(() => {
    if (!page) return;
    let cancelled = false;
    void page
      .getAnnotations({ intent: 'display' })
      .then((annotations: unknown[]) => {
        if (cancelled) return;
        const viewport = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
        const found: PageLink[] = [];
        for (const item of annotations as {
          id?: string;
          subtype?: string;
          rect?: number[];
          url?: string;
          unsafeUrl?: string;
          dest?: unknown;
        }[]) {
          if (item.subtype !== 'Link' || !item.rect) continue;
          const url = item.url ?? item.unsafeUrl ?? null;
          if (!url && !item.dest) continue;
          const [left = 0, bottom = 0, right = 0, top = 0] = item.rect;
          const [x1, y1] = viewport.convertToViewportPoint(left, bottom) as [number, number];
          const [x2, y2] = viewport.convertToViewportPoint(right, top) as [number, number];
          found.push({
            id: item.id ?? String(found.length),
            rect: [
              Math.min(x1, x2) / viewport.width,
              Math.min(y1, y2) / viewport.height,
              Math.abs(x2 - x1) / viewport.width,
              Math.abs(y2 - y1) / viewport.height,
            ],
            url,
            dest: item.dest ?? null,
          });
        }
        setLinks(found);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [page, rotation]);
  return links;
}

interface Props {
  book: PdfBook;
  slot: Slot;
  top: number;
  hidden: boolean;
  scale: number;
  rotation: number;
  dark: boolean;
  highlights: Highlight[];
  hits: PdfHit[];
  activeHit: string | null;
  onLink: (link: PageLink) => void;
}

export const PdfPage = memo(function PdfPage({
  book,
  slot,
  top,
  hidden,
  scale,
  rotation,
  dark,
  highlights,
  hits,
  activeHit,
  onLink,
}: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [failed, setFailed] = useState(false);
  const showSpinner = useDelayed(!drawn && !failed);
  const links = useLinks(page, rotation);

  useEffect(() => {
    let cancelled = false;
    void book.doc.getPage(slot.page).then(
      (loaded) => {
        if (!cancelled) setPage(loaded);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [book, slot.page]);

  // The new drawing replaces the old only once it's finished, so zooming never shows a blank page.
  const drawnRotation = useRef(rotation);
  useEffect(() => {
    const box = holder.current;
    if (!page || !box) return;
    if (drawnRotation.current !== rotation) {
      box.replaceChildren();
      drawnRotation.current = rotation;
    }
    let cancelled = false;
    let cancel: (() => void) | null = null;
    const timer = setTimeout(
      () => {
        const turned = (page.rotate + rotation) % 360;
        const size = page.getViewport({ scale, rotation: turned });
        const viewport = page.getViewport({
          scale: scale * drawRatio(size.width, size.height),
          rotation: turned,
        });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const task = page.render({ canvas, viewport });
        cancel = () => {
          task.cancel();
        };
        task.promise.then(
          () => {
            cancel = null;
            if (cancelled) return;
            const old = box.firstElementChild;
            box.replaceChildren(canvas);
            if (old instanceof HTMLCanvasElement) old.width = 0;
            setDrawn(true);
            setFailed(false);
          },
          () => {
            cancel = null;
            canvas.width = 0;
            if (!cancelled) setFailed(true);
          },
        );
      },
      box.firstElementChild ? REDRAW_DELAY : FIRST_DRAW_DELAY,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
      cancel?.();
    };
  }, [page, rotation, scale]);

  // A page that has left gives its memory back.
  useEffect(() => {
    const box = holder.current;
    if (!page) return;
    return () => {
      const canvas = box?.firstElementChild;
      if (canvas instanceof HTMLCanvasElement) canvas.width = 0;
      page.cleanup();
    };
  }, [page]);

  // Real text over the drawing, for selecting. It follows zoom through a CSS variable, then
  // settles its letter spacing once the zoom has stopped.
  const scaleNow = useRef(scale);
  const textLayer = useRef<InstanceType<PdfBook['lib']['TextLayer']> | null>(null);
  useEffect(() => {
    const element = layer.current;
    if (!page || !element) return;
    let made: InstanceType<PdfBook['lib']['TextLayer']> | null = null;
    const timer = setTimeout(() => {
      made = new book.lib.TextLayer({
        textContentSource: page.streamTextContent({ includeMarkedContent: true, disableNormalization: true }),
        container: element,
        viewport: page.getViewport({ scale: scaleNow.current, rotation: (page.rotate + rotation) % 360 }),
      });
      textLayer.current = made;
      made.render().then(
        () => {
          const end = document.createElement('div');
          end.className = styles.endOfContent ?? '';
          element.append(end);
        },
        () => undefined,
      );
    }, TEXT_DELAY);
    return () => {
      clearTimeout(timer);
      made?.cancel();
      textLayer.current = null;
      element.replaceChildren();
    };
  }, [book, page, rotation]);

  useEffect(() => {
    scaleNow.current = scale;
    if (!page) return;
    const timer = setTimeout(() => {
      textLayer.current?.update({
        viewport: page.getViewport({ scale, rotation: (page.rotate + rotation) % 360 }),
      });
    }, REDRAW_DELAY);
    return () => {
      clearTimeout(timer);
    };
  }, [page, rotation, scale]);

  const layerStyle = useMemo(
    () =>
      ({
        '--total-scale-factor': scale,
        '--scale-round-x': '1px',
        '--scale-round-y': '1px',
      }) as React.CSSProperties,
    [scale],
  );

  return (
    <div
      className={styles.page}
      data-page={slot.page}
      data-dark={dark || undefined}
      role="img"
      aria-label={`Page ${String(slot.page)}`}
      style={{
        left: slot.left,
        top,
        width: slot.width,
        height: slot.height,
        visibility: hidden ? 'hidden' : undefined,
      }}
    >
      <div ref={holder} className={styles.canvas} />
      {highlights.map((mark) =>
        mark.anchor.kind === 'pdf'
          ? mark.anchor.rects.map((rect, index) => (
              <div
                key={`${mark.id}-${String(index)}`}
                className={styles.mark}
                style={{ ...rectStyle(rect, rotation), backgroundColor: HIGHLIGHT_HEX[mark.color] }}
              />
            ))
          : null,
      )}
      {hits.map((hit) =>
        hit.rects.map((rect, index) => (
          <div
            key={`${hit.id}-${String(index)}`}
            className={styles.hit}
            data-active={hit.id === activeHit || undefined}
            style={rectStyle(rect, rotation)}
          />
        )),
      )}
      <div ref={layer} className={styles.textLayer} data-text-layer style={layerStyle} />
      {links.map((link) => (
        <button
          key={link.id}
          type="button"
          tabIndex={-1}
          className={styles.link}
          title={link.url ?? undefined}
          aria-label={link.url ? `Open ${link.url}` : 'Go to the linked place'}
          style={rectStyle(link.rect, 0)}
          onClick={() => {
            onLink(link);
          }}
        />
      ))}
      {!drawn && !failed && showSpinner && (
        <div className={styles.pageState}>
          <Spinner size={18} />
        </div>
      )}
      {failed && !drawn && <div className={styles.pageState}>This page couldn't be drawn.</div>}
    </div>
  );
});
