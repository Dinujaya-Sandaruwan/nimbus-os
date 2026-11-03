import { createContext, useContext, type MouseEvent } from 'react';

import { isNote } from './resolve';

export interface PreviewOptions {
  heading?: string | null;
  block?: string | null;
  /** How long the pointer has to rest. Rows being scanned want longer than a link in prose. */
  delay?: number;
  /** Beside rows in a panel, under words in a line. */
  side?: 'below' | 'beside';
}

export interface NotePreviews {
  show: (anchor: Element, rel: string, options: PreviewOptions) => void;
  /** The pointer's gone, but it may be on its way to the popover. */
  leave: () => void;
  /** Gone now: whatever was hovered has been clicked. */
  cancel: () => void;
}

/** Lives here because the tree and links panel ask for what the reader draws. */
export const PreviewContext = createContext<NotePreviews | null>(null);

interface PreviewHandlers {
  onMouseEnter?: (event: MouseEvent<HTMLElement>) => void;
  onMouseLeave?: () => void;
  onMouseDown?: () => void;
}

const NONE: PreviewHandlers = {};

/** The handlers for one row, for a list that can't call a hook per row. */
export function previewHandlers(
  previews: NotePreviews | null,
  rel: string | null,
  options: PreviewOptions = {},
): PreviewHandlers {
  if (!previews || !rel || !isNote(rel)) return NONE;
  return {
    onMouseEnter: (event) => {
      // A button held down means a drag or a text selection passing over.
      if (event.buttons === 0) previews.show(event.currentTarget, rel, options);
    },
    onMouseLeave: previews.leave,
    onMouseDown: previews.cancel,
  };
}

/** Spread on whatever stands for a note, to preview it when the pointer rests there. */
export function usePreviewHover(rel: string | null, options: PreviewOptions = {}): PreviewHandlers {
  return previewHandlers(useContext(PreviewContext), rel, options);
}
