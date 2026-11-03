/** What Books remembers about a book and where a reader is in it. */
import type { TextPoint } from './epub/locator';

export type BookFormat = 'epub' | 'pdf';

/** A place in an EPUB: a node and offset, with a fraction to fall back on. */
export interface EpubLocation {
  kind: 'epub';
  spine: number;
  path: string;
  offset: number;
  /** How far through the chapter, 0 to 1. */
  fraction: number;
}

/** A place in a PDF: a page (from 1) and how far down it, 0 to 1. */
export interface PdfLocation {
  kind: 'pdf';
  page: number;
  y: number;
}

export type BookLocation = EpubLocation | PdfLocation;

export interface Bookmark {
  id: string;
  location: BookLocation;
  /** Chapter or page, for the list. */
  label: string;
  /** The first words at the place, in the reader's own library. */
  excerpt: string;
  progress: number;
  createdAt: number;
}

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink' | 'purple';
export const HIGHLIGHT_COLORS: HighlightColor[] = ['yellow', 'green', 'blue', 'pink', 'purple'];

export type HighlightAnchor =
  | { kind: 'epub'; spine: number; start: TextPoint; end: TextPoint }
  /** Rectangles of the unrotated page, each [x, y, width, height] from 0 to 1. */
  | { kind: 'pdf'; page: number; rects: [number, number, number, number][] };

export interface Highlight {
  id: string;
  anchor: HighlightAnchor;
  color: HighlightColor;
  text: string;
  note: string;
  label: string;
  progress: number;
  createdAt: number;
}

/** How large a PDF's pages show: fitted to the window, or at a size someone chose. */
export type PdfZoom = { fit: 'auto' | 'width' | 'page' } | { fit: 'custom'; scale: number };

export interface PdfView {
  /** Clockwise, on top of the way the file has its pages. */
  rotation: number;
  zoom: PdfZoom;
}

export interface BookState {
  location: BookLocation | null;
  progress: number;
  bookmarks: Bookmark[];
  highlights: Highlight[];
  favourite: boolean;
  finished: boolean;
  /** When it was last opened, or 0 if it never has been. */
  lastOpened: number;
  pdfView?: PdfView;
}

export const emptyBookState = (): BookState => ({
  location: null,
  progress: 0,
  bookmarks: [],
  highlights: [],
  favourite: false,
  finished: false,
  lastOpened: 0,
});

export const newId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
