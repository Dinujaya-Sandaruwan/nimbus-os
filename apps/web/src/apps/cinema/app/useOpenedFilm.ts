import { useState, type Dispatch, type SetStateAction } from 'react';

import type { AppProps } from '@/apps/types';

import { filmOfPath, type FilmSource } from '../shared/film';

/**
 * The film being watched. There's one Cinema window, so a film opened from elsewhere arrives here
 * as new args, also while another is playing. Asking for the one already playing leaves it as is.
 */
export function useOpenedFilm(
  args: AppProps['args'],
): [FilmSource | null, Dispatch<SetStateAction<FilmSource | null>>] {
  const [film, setFilm] = useState<FilmSource | null>(() =>
    args?.path ? filmOfPath(args.path) : null,
  );
  const [seenArgs, setSeenArgs] = useState(args);
  if (args !== seenArgs) {
    setSeenArgs(args);
    const path = args?.path;
    if (path) setFilm((was) => (was?.path === path ? was : filmOfPath(path)));
  }
  return [film, setFilm];
}
