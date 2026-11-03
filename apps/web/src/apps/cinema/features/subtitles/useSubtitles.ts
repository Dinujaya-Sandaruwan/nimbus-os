import { useCallback, useEffect, useMemo, useState } from 'react';

import type { FilmSource } from '../../shared/film';
import { usePrefs } from '../../shared/prefs';

import type { Cue } from './parse';
import { findSubtitles, sourceFromFile, sourceFromPath, type SubtitleSource } from './tracks';
import { useCueTrack } from './useCueTrack';

export interface SubtitlesState {
  sources: SubtitleSource[];
  active: SubtitleSource | null;
  /** The source being read, so its row can show that it's working. */
  loading: string | null;
  cues: Cue[];
  /** Seconds added to the film's clock when finding a line. */
  delay: number;
  problem: string | null;
  select: (source: SubtitleSource | null) => void;
  cycle: () => string;
  setDelay: (delay: number) => void;
  addFile: (file: File) => Promise<void>;
  addPath: (path: string) => void;
}

/** The subtitles a film has, and which of them is showing. */
export function useSubtitles(film: FilmSource): SubtitlesState {
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [sources, setSources] = useState<SubtitleSource[]>([]);
  const [delay, setDelay] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const { active, loading, cues, choose: show, abandon } = useCueTrack(setProblem);

  const choose = useCallback(
    (source: SubtitleSource | null, remember: boolean) => {
      if (remember) {
        usePrefs.getState().update({
          subtitleLanguage: source ? (source.language ?? 'other') : 'off',
        });
      }
      show(source);
    },
    [show],
  );

  useEffect(() => {
    const run = { cancelled: false };
    abandon();
    void (film.path ? findSubtitles(film.path) : Promise.resolve([])).then((found) => {
      if (run.cancelled) return;
      setLoadedFor(film.id);
      setSources(found);
      show(null);
      setDelay(0);
      const wanted = usePrefs.getState().subtitleLanguage;
      const first = found.find((source) => source.language === wanted);
      if (first) choose(first, false);
    });
    return () => {
      run.cancelled = true;
    };
  }, [film, choose, show, abandon]);

  const add = useCallback(
    (source: SubtitleSource) => {
      setSources((known) =>
        known.some((other) => other.id === source.id) ? known : [...known, source],
      );
      choose(source, false);
    },
    [choose],
  );

  const addFile = useCallback(
    async (file: File) => {
      try {
        add(await sourceFromFile(file));
      } catch (error) {
        setProblem(error instanceof Error ? error.message : String(error));
      }
    },
    [add],
  );

  const addPath = useCallback((path: string) => add(sourceFromPath(path)), [add]);
  const select = useCallback((source: SubtitleSource | null) => choose(source, true), [choose]);

  const current = useMemo(
    () => (loadedFor === film.id ? sources : []),
    [loadedFor, film.id, sources],
  );

  const cycle = useCallback((): string => {
    if (current.length === 0) return 'This video has no subtitles';
    const at = active ? current.findIndex((source) => source.id === active.id) : -1;
    const next = current[at + 1] ?? null;
    choose(next, true);
    return next ? `Subtitles: ${next.label}` : 'Subtitles off';
  }, [active, current, choose]);

  return {
    sources: current,
    active,
    loading,
    cues,
    delay,
    problem,
    select,
    cycle,
    setDelay,
    addFile,
    addPath,
  };
}
