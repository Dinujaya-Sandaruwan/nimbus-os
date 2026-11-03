import { useEffect, useState } from 'react';

import { DocumentStore } from '../shared/data/DocumentStore';
import { VaultIndex } from '../shared/data/VaultIndex';
import { realIo } from '../shared/io';
import type { VaultIo } from '../shared/types';

export interface Engine {
  root: string;
  io: VaultIo;
  index: VaultIndex;
  store: DocumentStore;
}

function createEngine(root: string, io: VaultIo): Engine {
  const index = new VaultIndex(root, io);
  const store = new DocumentStore(root, io, {
    // Whatever gets read for showing saves the index a read of its own.
    onRead: (rel, text, entry) => index.ingest(rel, text, entry),
  });
  index.start();
  return { root, io, index, store };
}

/** The index and open notes of one vault, for as long as it's the one showing. */
export function useEngine(root: string | null, io: VaultIo = realIo): Engine | null {
  const [engine, setEngine] = useState<Engine | null>(null);

  useEffect(() => {
    if (root === null) return;
    const created = createEngine(root, io);
    // It can't be made while rendering: it starts reading the disk the moment it exists.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEngine(created);
    return () => {
      created.index.dispose();
      // Anything still unsaved goes out before it lets go.
      void created.store.flushAll().finally(() => created.store.dispose());
    };
  }, [root, io]);

  return engine;
}
