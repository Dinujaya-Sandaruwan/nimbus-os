import { createContext, useContext } from 'react';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import type { VaultIo, VaultNavigator } from '../../shared/types';

/** What a rendered note needs to know about the vault around it. */
export interface ReaderEnv {
  /** The note being drawn, which relative links start from. */
  rel: string;
  root: string;
  io: VaultIo;
  index: Pick<VaultIndex, 'subscribe' | 'textOf'>;
  nav: VaultNavigator;
  /** The file a link in this note means. */
  resolve(target: string): string | null;
  /** The same, for links in another note that's embedded here. */
  resolveFrom(rel: string): (target: string) => string | null;
  /** False until all folders are listed: nothing can be called missing before then. */
  listed: boolean;
  /** Set for the note itself; embedded copies can't tick their boxes. */
  onToggleTask: ((line: number) => void) | null;
  /** The scrolling element, which images use to tell when they're nearly in view. */
  scroller: HTMLElement | null;
  /** The chain of notes embedding this one, to stop a note embedding itself forever. */
  stack: readonly string[];
  footnotes: ReadonlyMap<string, number>;
}

export const ReaderContext = createContext<ReaderEnv | null>(null);

export function useReaderEnv(): ReaderEnv {
  const env = useContext(ReaderContext);
  if (!env) throw new Error('useReaderEnv outside a reader');
  return env;
}
