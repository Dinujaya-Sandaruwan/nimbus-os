/** Every song Music knows about, put together by the app and read by its features. */
import { createContext, useContext } from 'react';

import type { Track } from '@/stores/player';

export interface Catalogue {
  /** Driving Music first, then the listener's own files. */
  all: Track[];
  driving: Track[];
  local: Track[];
  byPath: Map<string, Track>;
  /** The folder local songs live in. */
  folder: string;
  /** True until the first look through the folder finishes. */
  loading: boolean;
}

export const CatalogueContext = createContext<Catalogue | null>(null);

export function useCatalogue(): Catalogue {
  const catalogue = useContext(CatalogueContext);
  if (!catalogue) throw new Error('useCatalogue needs a CatalogueContext above it.');
  return catalogue;
}
