import {
  ChevronLeft,
  ChevronRight,
  FolderOpen,
  PanelLeft,
  RotateCcw,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { formatBytes } from '@/lib/format';
import type { PDFDocumentProxy } from '@/lib/pdf';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs, type FileEntry } from '@/system/fs';
import { basename, dirname } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';

import { ImageView, type Zoom } from './ImageView';
import { PdfView } from './PdfView';
import styles from './Viewer.module.css';
import { formatScale, stepScale, type Size } from './zoom';

const MAX_BYTES = 128 * 1024 * 1024;

type Loaded =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'image'; url: string; entry: FileEntry }
  | { kind: 'pdf'; doc: PDFDocumentProxy; entry: FileEntry };

const viewable = (entry: Pick<FileEntry, 'name' | 'type' | 'mode'>) => {
  const { category } = typeOfEntry(entry);
  return category === 'image' || category === 'pdf';
};

function useDocument(path: string | null): Loaded {
  const [loaded, setLoaded] = useState<Loaded>(path ? { kind: 'loading' } : { kind: 'none' });
  useEffect(() => {
    if (!path) return;
    // Mutated by the cleanup below; an object keeps TypeScript from assuming
    // it never changes.
    const run = { cancelled: false };
    let url: string | null = null;
    let task: { destroy: () => Promise<void> } | null = null;
    queueMicrotask(() => !run.cancelled && setLoaded({ kind: 'loading' }));
    void (async () => {
      try {
        const entry = await fs.stat(path);
        if (!entry) throw new Error('The file no longer exists.');
        if (entry.size > MAX_BYTES) throw new Error('This file is too large to open here.');
        const type = typeOfEntry(entry);
        const data = await fs.read(path);
        if (type.category === 'pdf') {
          const { pdfjs } = await import('@/lib/pdf');
          const loading = pdfjs.getDocument({ data });
          task = loading;
          const doc = await loading.promise;
          if (!run.cancelled) setLoaded({ kind: 'pdf', doc, entry });
        } else if (type.category === 'image') {
          url = URL.createObjectURL(new Blob([data], { type: type.mime }));
          if (!run.cancelled) setLoaded({ kind: 'image', url, entry });
        } else {
          throw new Error('Viewer opens pictures and PDF documents.');
        }
      } catch (error) {
        if (!run.cancelled) {
          setLoaded({
            kind: 'error',
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }
    })();
    return () => {
      run.cancelled = true;
      if (url) URL.revokeObjectURL(url);
      void task?.destroy();
    };
  }, [path]);
  return loaded;
}

/** Other pictures in the same folder, for stepping through them. */
function useSiblings(path: string | null, enabled: boolean): string[] {
  const [siblings, setSiblings] = useState<string[]>([]);
  useEffect(() => {
    if (!path || !enabled) return;
    let cancelled = false;
    void fs
      .list(dirname(path))
      .then((entries) => {
        if (cancelled) return;
        const images = entries
          .filter((e) => typeOfEntry(e).category === 'image' && !e.name.startsWith('.'))
          .map((e) => e.path)
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        setSiblings(images);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [path, enabled]);
  return siblings;
}

export default function ViewerApp({ args }: AppProps) {
  const window = useWindow();
  const [path, setPath] = useState<string | null>(
    typeof args?.path === 'string' ? args.path : null,
  );
  const loaded = useDocument(path);
  const [zoom, setZoom] = useState<Zoom>({ mode: 'fit' });
  const [scale, setScale] = useState(1);
  const [natural, setNatural] = useState<Size | null>(null);
  const [rotation, setRotation] = useState(0);
  const [page, setPage] = useState(1);
  const [goTo, setGoTo] = useState({ page: 1, token: 0 });
  const [thumbnails, setThumbnails] = useState(true);
  const siblings = useSiblings(path, loaded.kind === 'image');

  const name = path ? basename(path) : 'Viewer';
  const pages = loaded.kind === 'pdf' ? loaded.doc.numPages : 0;
  const index = path ? siblings.indexOf(path) : -1;

  useEffect(() => {
    window.setTitle(name);
  }, [name, window]);

  const show = (next: string) => {
    setPath(next);
    setZoom({ mode: 'fit' });
    setRotation(0);
    setPage(1);
  };

  const step = (delta: number) => {
    const next = siblings[index + delta];
    if (next) show(next);
  };

  const zoomBy = (direction: 1 | -1) =>
    setZoom({ mode: 'fixed', scale: stepScale(scale, direction) });
  const goToPage = (target: number) => {
    const clamped = Math.min(pages, Math.max(1, target));
    setGoTo((g) => ({ page: clamped, token: g.token + 1 }));
  };

  const open = async () => {
    const target = await showOpenDialog({
      windowId: window.id,
      directory: path ? dirname(path) : undefined,
      accept: viewable,
    });
    if (target) show(target);
  };

  const onMeasureImage = useCallback((s: number, size: Size) => {
    setScale(s);
    setNatural(size);
  }, []);
  const onMeasurePdf = useCallback((s: number) => setScale(s), []);

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'File',
        entries: [{ label: 'Open…', shortcut: '⌥O', onSelect: () => void open() }],
      },
      {
        label: 'View',
        entries: [
          { label: 'Zoom In', shortcut: '⌥=', onSelect: () => zoomBy(1) },
          { label: 'Zoom Out', shortcut: '⌥-', onSelect: () => zoomBy(-1) },
          {
            label: 'Actual Size',
            shortcut: '⌥0',
            onSelect: () => setZoom({ mode: 'fixed', scale: 1 }),
          },
          { label: 'Zoom to Fit', shortcut: '⌥9', onSelect: () => setZoom({ mode: 'fit' }) },
          ...(loaded.kind === 'pdf'
            ? [
                { type: 'separator' as const },
                {
                  label: 'Page Thumbnails',
                  checked: thumbnails,
                  onSelect: () => setThumbnails((v) => !v),
                },
              ]
            : []),
        ],
      },
      ...(loaded.kind === 'image'
        ? [
            {
              label: 'Tools',
              entries: [
                {
                  label: 'Rotate Left',
                  shortcut: '⌥L',
                  onSelect: () => setRotation((r) => (r + 270) % 360),
                },
                {
                  label: 'Rotate Right',
                  shortcut: '⌥R',
                  onSelect: () => setRotation((r) => (r + 90) % 360),
                },
              ],
            },
          ]
        : []),
      ...(loaded.kind === 'pdf'
        ? [
            {
              label: 'Go',
              entries: [
                { label: 'Previous Page', shortcut: '⌥↑', onSelect: () => goToPage(page - 1) },
                { label: 'Next Page', shortcut: '⌥↓', onSelect: () => goToPage(page + 1) },
                { label: 'First Page', onSelect: () => goToPage(1) },
                { label: 'Last Page', onSelect: () => goToPage(pages) },
              ],
            },
          ]
        : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loaded.kind, scale, thumbnails, page, pages, path],
  );
  useAppMenus(window.id, menus);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const code = event.code;
    if (event.altKey && (code === 'Equal' || code === 'NumpadAdd')) zoomBy(1);
    else if (event.altKey && (code === 'Minus' || code === 'NumpadSubtract')) zoomBy(-1);
    else if (event.altKey && code === 'Digit0') setZoom({ mode: 'fixed', scale: 1 });
    else if (event.altKey && code === 'Digit9') setZoom({ mode: 'fit' });
    else if (event.altKey && code === 'KeyO') void open();
    else if (event.altKey && code === 'KeyR' && loaded.kind === 'image')
      setRotation((r) => (r + 90) % 360);
    else if (event.altKey && code === 'KeyL' && loaded.kind === 'image')
      setRotation((r) => (r + 270) % 360);
    else if (loaded.kind === 'image' && event.key === 'ArrowLeft') step(-1);
    else if (loaded.kind === 'image' && event.key === 'ArrowRight') step(1);
    else if (loaded.kind === 'pdf' && event.altKey && event.key === 'ArrowUp') goToPage(page - 1);
    else if (loaded.kind === 'pdf' && event.altKey && event.key === 'ArrowDown') goToPage(page + 1);
    else return;
    event.preventDefault();
  };

  const info =
    loaded.kind === 'image' && natural
      ? `${natural.width} × ${natural.height} · ${formatBytes(loaded.entry.size)}`
      : loaded.kind === 'pdf'
        ? `${pages} ${pages === 1 ? 'page' : 'pages'} · ${formatBytes(loaded.entry.size)}`
        : '';

  return (
    <div className={styles.viewer} onKeyDown={onKeyDown} tabIndex={-1}>
      <div
        className={styles.toolbar}
        onPointerDown={(event) => {
          if (!(event.target as HTMLElement).closest('button, input')) window.startDrag(event);
        }}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest('button, input')) window.toggleMaximize();
        }}
      >
        {loaded.kind === 'pdf' && (
          <button
            type="button"
            className={styles.tool}
            aria-label="Page thumbnails"
            aria-pressed={thumbnails}
            onClick={() => setThumbnails((v) => !v)}
          >
            <PanelLeft size={16} />
          </button>
        )}
        <div className={styles.titleBlock}>
          <div className={styles.title}>{name}</div>
          {info && <div className={styles.info}>{info}</div>}
        </div>
        {loaded.kind === 'image' && siblings.length > 1 && (
          <div className={styles.group}>
            <button
              type="button"
              className={styles.tool}
              aria-label="Previous picture"
              disabled={index <= 0}
              onClick={() => step(-1)}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              className={styles.tool}
              aria-label="Next picture"
              disabled={index < 0 || index >= siblings.length - 1}
              onClick={() => step(1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        )}
        {loaded.kind === 'pdf' && (
          <label className={styles.pageField}>
            <input
              aria-label="Page"
              value={page}
              onChange={(event) => {
                const value = Number(event.target.value);
                if (Number.isFinite(value) && value >= 1) setPage(value);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') goToPage(page);
              }}
            />
            of {pages}
          </label>
        )}
        {(loaded.kind === 'image' || loaded.kind === 'pdf') && (
          <div className={styles.group}>
            <button
              type="button"
              className={styles.tool}
              aria-label="Zoom out"
              onClick={() => zoomBy(-1)}
            >
              <ZoomOut size={16} />
            </button>
            <button
              type="button"
              className={styles.scale}
              title="Zoom to fit"
              onClick={() =>
                setZoom(zoom.mode === 'fit' ? { mode: 'fixed', scale: 1 } : { mode: 'fit' })
              }
            >
              {formatScale(scale)}
            </button>
            <button
              type="button"
              className={styles.tool}
              aria-label="Zoom in"
              onClick={() => zoomBy(1)}
            >
              <ZoomIn size={16} />
            </button>
          </div>
        )}
        {loaded.kind === 'image' && (
          <div className={styles.group}>
            <button
              type="button"
              className={styles.tool}
              aria-label="Rotate left"
              onClick={() => setRotation((r) => (r + 270) % 360)}
            >
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              className={styles.tool}
              aria-label="Rotate right"
              onClick={() => setRotation((r) => (r + 90) % 360)}
            >
              <RotateCw size={15} />
            </button>
          </div>
        )}
      </div>

      <div className={styles.body}>
        {loaded.kind === 'image' && (
          <ImageView
            key={loaded.url}
            src={loaded.url}
            alt={name}
            zoom={zoom}
            rotation={rotation}
            onZoomChange={setZoom}
            onMeasure={onMeasureImage}
          />
        )}
        {loaded.kind === 'pdf' && (
          <PdfView
            doc={loaded.doc}
            zoom={zoom}
            showThumbnails={thumbnails}
            goTo={goTo}
            onMeasure={onMeasurePdf}
            onPageChange={setPage}
          />
        )}
        {loaded.kind === 'loading' && <div className={styles.message}>Opening {name}…</div>}
        {loaded.kind === 'error' && (
          <div className={styles.message} role="alert">
            {loaded.message}
          </div>
        )}
        {loaded.kind === 'none' && (
          <div className={styles.message}>
            <p>Open a picture or a PDF document.</p>
            <button type="button" className={styles.openButton} onClick={() => void open()}>
              <FolderOpen size={15} /> Open…
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
