import { useEffect, useMemo, useState } from 'react';

import { readMeta } from '../../shared/film';
import { usePrefs } from '../../shared/prefs';

import { sortFilms } from './sorting';

/** What's either side of a film. */
export interface Around<T> {
  previous: T | undefined;
  next: T | undefined;
}

/** How long each film is, read one at a time and only while something asks. */
function useDurations(films: { path: string }[]): Map<string, number | null> {
  const [durations, setDurations] = useState(new Map<string, number | null>());
  useEffect(() => {
    const run = { cancelled: false };
    void (async () => {
      for (const film of films) {
        const meta = await readMeta(film.path);
        if (run.cancelled) return;
        setDurations((known) => new Map(known).set(film.path, meta?.duration ?? null));
      }
    })();
    return () => {
      run.cancelled = true;
    };
  }, [films]);
  return durations;
}

const NO_FILMS: { name: string; path: string }[] = [];

/**
 * The films before and after this one, in the order the library shows them.
 *
 * What's been watched is read once, on the way in. Watching a film makes it the most recent, so a
 * live Recent order would lift each film to the top as it starts and Next would go back and forth
 * between the same two.
 */
export function useFilmOrder<T extends { name: string; path: string }>(
  films: T[],
  current: string | null,
): Around<T> {
  const sort = usePrefs((state) => state.librarySort);
  const [seen] = useState(() => {
    const { places, watched } = usePrefs.getState();
    return { places, watched };
  });
  const durations = useDurations(sort === 'length' ? films : NO_FILMS);

  return useMemo(() => {
    // As in the library: lengths arrive one at a time, and name order holds until they're all in.
    const measuring = sort === 'length' && films.some((film) => !durations.has(film.path));
    const ordered = sortFilms(films, measuring ? 'name' : sort, {
      durationOf: (path) => durations.get(path) ?? seen.places[path]?.duration ?? null,
      seenAt: (path) => Math.max(seen.places[path]?.at ?? 0, seen.watched[path] ?? 0),
    });
    const at = ordered.findIndex((film) => film.path === current);
    if (at < 0) return { previous: undefined, next: undefined };
    return { previous: ordered[at - 1], next: ordered[at + 1] };
  }, [films, current, sort, durations, seen]);
}
