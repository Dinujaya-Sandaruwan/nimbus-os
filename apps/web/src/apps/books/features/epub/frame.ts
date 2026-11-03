/**
 * One chapter in a sandboxed iframe. The sandbox has allow-same-origin and not
 * allow-scripts: nothing in the book can run, and the reader drives the page
 * from out here, because a frame with no scripts can't do anything for itself.
 */
import { leavesOf } from '../../shared/epub/locator';
import { HIGHLIGHT_COLORS } from '../../shared/types';

/** How long a chapter's fonts and images may hold up showing it. */
const READY_CAP = 1500;

export interface BookFrame {
  spine: number;
  el: HTMLIFrameElement;
  doc: Document;
  win: Window;
  /** Text and pictures in reading order, worked out once. */
  leaves: () => Node[];
  /** Highlights painted here, for telling which one a click landed on. */
  annotations: Map<string, Range>;
  setCss: (css: string) => void;
  /** Replaces one named layer of painted ranges. */
  paint: (layer: string, ranges: Range[]) => void;
  dispose: () => void;
}

interface HighlightWindow {
  Highlight: typeof Highlight;
  CSS: typeof CSS;
}

const LAYER_PRIORITY: Record<string, number> = {
  'nb-search': 2,
  'nb-search-active': 3,
  'nb-speech': 4,
};

async function untilReady(doc: Document): Promise<void> {
  const images = [...doc.images]
    .filter((image) => !image.complete)
    .map(
      (image) =>
        new Promise<void>((resolve) => {
          image.addEventListener('load', () => {
            resolve();
          });
          image.addEventListener('error', () => {
            resolve();
          });
        }),
    );
  await Promise.race([
    Promise.all([doc.fonts.ready, ...images]),
    new Promise((resolve) => setTimeout(resolve, READY_CAP)),
  ]);
}

export async function createFrame(
  parent: HTMLElement,
  html: string,
  spine: number,
  css: string,
): Promise<BookFrame> {
  const el = document.createElement('iframe');
  el.setAttribute('sandbox', 'allow-same-origin');
  el.setAttribute('referrerpolicy', 'no-referrer');
  el.setAttribute('title', 'Book page');
  el.setAttribute('tabindex', '-1');
  el.style.cssText =
    'position:absolute;border:0;background:transparent;display:block;visibility:hidden;left:0;top:0';
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const loaded = new Promise<void>((resolve) => {
    el.addEventListener(
      'load',
      () => {
        resolve();
      },
      { once: true },
    );
  });
  el.src = url;
  parent.appendChild(el);
  await loaded;
  URL.revokeObjectURL(url);
  const doc = el.contentDocument;
  const win = el.contentWindow;
  if (!doc || !win) {
    el.remove();
    throw new Error('The page frame did not open');
  }
  let style = doc.getElementById('nb-user') as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement('style');
    style.id = 'nb-user';
    doc.head.appendChild(style);
  }
  const userStyle = style;
  userStyle.textContent = css;
  await untilReady(doc);

  let leaves: Node[] | null = null;
  const owned = new Set<string>();
  const frame: BookFrame = {
    spine,
    el,
    doc,
    win,
    annotations: new Map(),
    leaves: () => (leaves ??= leavesOf(doc.body)),
    setCss: (next) => {
      userStyle.textContent = next;
    },
    paint: (layer, ranges) => {
      const scope = win as unknown as HighlightWindow;
      if (ranges.length === 0) {
        scope.CSS.highlights.delete(layer);
        owned.delete(layer);
        return;
      }
      const highlight = new scope.Highlight(...ranges);
      highlight.priority = LAYER_PRIORITY[layer] ?? 1;
      scope.CSS.highlights.set(layer, highlight);
      owned.add(layer);
    },
    dispose: () => {
      el.remove();
    },
  };
  return frame;
}

export const ANNOTATION_LAYERS = HIGHLIGHT_COLORS.map((color) => `nb-${color}`);

export interface FrameHandlers {
  /** Something happened in the frame, which events can't bubble out to say. */
  pointerDown: (frame: BookFrame, event: PointerEvent) => void;
  pointerUp: (frame: BookFrame, event: PointerEvent) => void;
  pointerMove: (event: MouseEvent, frame: BookFrame) => void;
  click: (frame: BookFrame, event: MouseEvent) => void;
  doubleClick: () => void;
  key: (event: KeyboardEvent) => void;
  wheel: (event: WheelEvent) => void;
  scroll: (frame: BookFrame) => void;
}

/** Listens on the frame's document from the parent, the only way anything can. */
export function wireFrame(frame: BookFrame, handlers: FrameHandlers): void {
  const { doc } = frame;
  doc.addEventListener('pointerdown', (event) => {
    handlers.pointerDown(frame, event);
  });
  doc.addEventListener('pointerup', (event) => {
    handlers.pointerUp(frame, event);
  });
  doc.addEventListener('mousemove', (event) => {
    handlers.pointerMove(event, frame);
  });
  doc.addEventListener('click', (event) => {
    event.preventDefault();
    handlers.click(frame, event);
  });
  doc.addEventListener('dblclick', () => {
    handlers.doubleClick();
  });
  doc.addEventListener('keydown', handlers.key);
  doc.addEventListener('wheel', handlers.wheel, { passive: false });
  doc.addEventListener(
    'scroll',
    () => {
      handlers.scroll(frame);
    },
    { passive: true },
  );
  // Nothing in a book should be dragged out as a file or link.
  doc.addEventListener('dragstart', (event) => {
    event.preventDefault();
  });
  doc.addEventListener('drop', (event) => {
    event.preventDefault();
  });
  doc.addEventListener('submit', (event) => {
    event.preventDefault();
  });
}
