/** A strip of little pages to find your way around a PDF by eye. */
import { memo, useEffect, useRef, useState } from 'react';

import { useNearScreen } from '@/hooks/useNearScreen';
import { usePageCanvas } from '@/hooks/usePageCanvas';
import type { PDFDocumentProxy, PDFPageProxy } from '@/lib/pdf';

import panels from '../../shared/panels.module.css';

import { rotatedSize, type PageSize } from './layout';
import styles from './pdf.module.css';

const WIDTH = 104;

const Thumb = memo(function Thumb({
  doc,
  number,
  size,
  rotation,
  dark,
  active,
  root,
  onSelect,
}: {
  doc: PDFDocumentProxy;
  number: number;
  size: PageSize;
  rotation: number;
  dark: boolean;
  active: boolean;
  root: HTMLElement | null;
  onSelect: (page: number) => void;
}) {
  const [near, setNear] = useState(false);
  const [box, isNear] = useNearScreen(root, '400px 0px');
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setNear(isNear);
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [isNear]);
  useEffect(() => {
    if (!near || page) return;
    let cancelled = false;
    void doc.getPage(number).then((loaded) => {
      if (!cancelled) setPage(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [doc, near, number, page]);
  const turned = rotatedSize(size, rotation);
  const scale = WIDTH / Math.max(1, turned.width);
  const canvas = usePageCanvas(page, scale, near, rotation);
  return (
    <div ref={box} className={styles.thumbCell}>
      <button
        type="button"
        className={styles.thumb}
        aria-label={`Page ${String(number)}`}
        aria-current={active || undefined}
        data-dark={dark || undefined}
        style={{ height: Math.round(turned.height * scale) }}
        onClick={() => {
          onSelect(number);
        }}
      >
        <canvas ref={canvas} />
      </button>
      <span className={styles.thumbNumber} data-active={active || undefined}>
        {number}
      </span>
    </div>
  );
});

export function Thumbnails({
  doc,
  sizes,
  rotation,
  dark,
  page,
  onSelect,
}: {
  doc: PDFDocumentProxy;
  sizes: PageSize[];
  rotation: number;
  dark: boolean;
  page: number;
  onSelect: (page: number) => void;
}) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const first = useRef(true);
  // The page being read stays in sight in the strip.
  useEffect(() => {
    const node = root?.querySelector('[aria-current="true"]');
    node?.scrollIntoView({ block: first.current ? 'center' : 'nearest' });
    if (root) first.current = false;
  }, [page, root]);
  return (
    <div ref={setRoot} className={`${panels.panelScroll} ${styles.thumbs}`}>
      {sizes.map((size, index) => (
        <Thumb
          key={index}
          doc={doc}
          number={index + 1}
          size={size}
          rotation={rotation}
          dark={dark}
          active={index + 1 === page}
          root={root}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
