/** Where the Podcasts window is, and the way back. */
import { useCallback, useMemo, useState } from 'react';

import type { DirectoryShow } from './directory/itunes';
import type { EpisodeRef } from './library/store';

export type Section =
  'home' | 'explore' | 'subscriptions' | 'queue' | 'downloads' | 'saved' | 'history' | 'settings';

export type Route =
  | { view: Exclude<Section, 'explore'> }
  | { view: 'explore'; query?: string; genre?: number }
  /** A show, by its feed, or by its directory entry until the feed is known. */
  | { view: 'show'; feedUrl?: string; preview?: DirectoryShow }
  | { view: 'episode'; item: EpisodeRef };

export interface Navigation {
  route: Route;
  /** The section the page belongs to, for the sidebar. */
  section: Section | null;
  canGoBack: boolean;
  go: (route: Route) => void;
  /** Changes the current page without adding to the way back (e.g. typing a search). */
  replace: (route: Route) => void;
  back: () => void;
  /** Starts again from a section. */
  open: (section: Section) => void;
}

const LIMIT = 50;

export function useNavigation(initial: Route = { view: 'home' }): Navigation {
  const [stack, setStack] = useState<Route[]>([initial]);
  const route = stack[stack.length - 1] ?? initial;

  const go = useCallback((next: Route) => setStack((s) => [...s.slice(-(LIMIT - 1)), next]), []);
  const replace = useCallback((next: Route) => setStack((s) => [...s.slice(0, -1), next]), []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const open = useCallback((section: Section) => setStack([{ view: section }]), []);

  return useMemo(() => {
    // Pages opened from a section belong to it; the first page decides.
    const root = stack[0]?.view;
    const section = root === 'show' || root === 'episode' || !root ? null : root;
    return { route, section, canGoBack: stack.length > 1, go, replace, back, open };
  }, [stack, route, go, replace, back, open]);
}
