/** What the two ways of laying out a book have in common. */
import type { EpubBook } from '../../shared/epub/book';
import type { RangeAnchor } from '../../shared/epub/locator';
import type { ReaderPrefs } from '../../shared/prefs';
import type { ReaderTheme } from '../../shared/themes';
import type { EpubLocation } from '../../shared/types';

import type { BookFrame, FrameHandlers } from './frame';

export interface Target {
  spine: number;
  path?: string;
  offset?: number;
  fraction?: number;
  fragment?: string | null;
  /** Start at the chapter's last page, as turning back into it does. */
  atEnd?: boolean;
}

export interface ViewStats {
  /** Current page within the chapter, from 0. */
  page: number;
  pages: number;
}

export interface ViewContext {
  book: EpubBook;
  prefs: () => ReaderPrefs;
  theme: () => ReaderTheme;
  handlers: FrameHandlers;
  /** A chapter has loaded: paint its highlights and search hits. */
  onFrame: (frame: BookFrame) => void;
  /** The place in view has changed. */
  onMoved: (cause: 'user' | 'layout') => void;
  /** A chapter failed to load. */
  onError: (error: unknown) => void;
  /** Whether motion should be left out. */
  reducedMotion: () => boolean;
}

export interface BookView {
  readonly mode: 'paged' | 'scroll';
  /** Goes to a place. Resolves once it is on screen. */
  show: (target: Target) => Promise<void>;
  next: () => void;
  prev: () => void;
  /** Sizes, fonts or theme changed: lay out again keeping the same place. */
  relayout: () => void;
  location: () => EpubLocation | null;
  stats: () => ViewStats;
  /** The chapters on screen now. */
  frames: () => BookFrame[];
  /** The frame holding a chapter, if it is loaded and in view. */
  frameFor: (spine: number) => BookFrame | null;
  /** Whether a place falls on what can be seen now. */
  isVisible: (location: EpubLocation) => boolean;
  /** Whether the end of a range has gone past the view. */
  /** Brings a point `along` a range (0 to 1, by default its end) into view. False if its frame isn't showing. */
  reveal: (frame: BookFrame, range: Range, along?: number) => boolean;
  /** Which page of the chapter a rectangle in a frame is on. */
  pageOf: (frame: BookFrame, rect: DOMRect) => number;
  /** Puts the strip back on its page if something scrolled it. */
  snap: (frame: BookFrame) => void;
  /** A click in a frame: from 0 to 1 across the reader. */
  stageFraction: (frame: BookFrame, clientX: number) => number;
  /** Where the point in a frame is, in the stage's coordinates. */
  toStage: (frame: BookFrame, rect: DOMRect) => DOMRect;
  destroy: () => void;
}

export type { RangeAnchor };

/** Inner sizes for a stage, shared by the layouts. */
export function maxTextWidth(prefs: ReaderPrefs): number {
  // About 70 characters a line in a typical book face, the comfortable end of a long measure.
  return Math.round(prefs.fontSize * 34);
}
