import { useCallback } from 'react';

import type { AppProps } from '@/apps/types';

import { Library } from '../features/library/Library';
import { findSubtitles } from '../features/subtitles/tracks';

import { useOpenedFilm } from './useOpenedFilm';
import { Watching } from './Watching';

async function languagesOf(path: string): Promise<string[]> {
  const sources = await findSubtitles(path);
  return [...new Set(sources.map((source) => source.language).filter((one) => one !== null))];
}

/** Cinema: a library of what's in Videos, and the player. */
export default function CinemaApp({ args }: AppProps) {
  const [film, setFilm] = useOpenedFilm(args);
  const goBack = useCallback(() => setFilm(null), [setFilm]);

  if (film) return <Watching film={film} onPlay={setFilm} onBack={goBack} />;
  return <Library onPlay={setFilm} languagesOf={languagesOf} />;
}
