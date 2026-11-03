/** Reading aloud from the place in view, for as long as a book is open. */
import { useEffect, useMemo, useSyncExternalStore, type RefObject } from 'react';

import type { EpubBook } from '../../shared/epub/book';

import type { BookView, Target } from './view';
import { AloudController } from './voice/controller';

export function useReadAloud({
  book,
  view,
  go,
}: {
  book: EpubBook;
  view: RefObject<BookView | null>;
  go: (target: Target) => Promise<void>;
}) {
  const controller = useMemo(
    () => new AloudController({ book, view: () => view.current, go }),
    [book, go, view],
  );
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  useEffect(
    () => () => {
      controller.dispose();
    },
    [controller],
  );
  return { ...state, controller };
}
