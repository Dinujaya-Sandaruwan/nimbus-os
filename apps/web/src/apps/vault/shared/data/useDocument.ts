import { useCallback, useEffect, useSyncExternalStore } from 'react';

import type { DocumentState, DocumentStore } from './DocumentStore';

/** A note's live state, loading it first if nothing else has. */
export function useDocument(store: DocumentStore, rel: string): DocumentState {
  const subscribe = useCallback(
    (listener: () => void) => store.subscribe(rel, listener),
    [store, rel],
  );
  const state = useSyncExternalStore(subscribe, () => store.get(rel));
  useEffect(() => {
    void store.open(rel);
  }, [store, rel]);
  return state;
}
