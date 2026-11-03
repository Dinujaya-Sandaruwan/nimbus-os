import { useEffect, useState } from 'react';

import { fs } from '@/system/fs';
import { typeOfEntry } from '@/system/fs/types';

import { readMeta, type FilmMeta, type FilmSource } from '../../shared/film';

/** Above this an ordinary guest file can't be handed to the player: it has to fit in memory. */
const MAX_READ = 512 * 1024 * 1024;

export interface LoadedFilm {
  filmId: string;
  url: string | null;
  meta: FilmMeta | null;
  problem: string | null;
}

/** Where the browser can fetch a film from. A film from a pack needs no reading at all. */
async function urlFor(film: FilmSource): Promise<{ url: string; made: boolean }> {
  if (film.file) return { url: URL.createObjectURL(film.file), made: true };
  const { path } = film;
  if (!path) throw new Error('This video is no longer there.');
  const direct = await fs.streamUrl(path);
  if (direct) return { url: direct, made: false };
  const entry = await fs.stat(path);
  if (!entry) throw new Error('This video is no longer there.');
  if (entry.size > MAX_READ) {
    throw new Error(
      'This video is too big to load from the machine. Use From Computer to play it straight from your disk.',
    );
  }
  const data = await fs.read(path);
  const blob = new Blob([data], { type: typeOfEntry(entry).mime });
  return { url: URL.createObjectURL(blob), made: true };
}

/** The URL and facts for a film, for as long as it's the one showing. */
export function useFilmSource(film: FilmSource): LoadedFilm | null {
  const [loaded, setLoaded] = useState<LoadedFilm | null>(null);

  useEffect(() => {
    const run = { cancelled: false };
    let made: string | null = null;
    void (async () => {
      try {
        const [source, meta] = await Promise.all([
          urlFor(film),
          film.path ? readMeta(film.path) : Promise.resolve(null),
        ]);
        if (source.made) made = source.url;
        if (run.cancelled) {
          if (made) URL.revokeObjectURL(made);
          return;
        }
        setLoaded({ filmId: film.id, url: source.url, meta, problem: null });
      } catch (error) {
        if (run.cancelled) return;
        const problem = error instanceof Error ? error.message : String(error);
        setLoaded({ filmId: film.id, url: null, meta: null, problem });
      }
    })();
    return () => {
      run.cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [film]);

  return loaded?.filmId === film.id ? loaded : null;
}
