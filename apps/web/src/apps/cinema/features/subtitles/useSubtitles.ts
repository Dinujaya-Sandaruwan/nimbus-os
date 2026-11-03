import { useCallback, useEffect, useMemo, useState } from 'react';

import type { FilmSource } from '../../shared/film';
import { usePrefs } from '../../shared/prefs';

import type { Cue } from './parse';
import {
  findSubtitles,
  secondSource,
  sourceFromFile,
  sourceFromPath,
  withDistinctLabel,
  type SubtitleSource,
} from './tracks';
import { useCueTrack } from './useCueTrack';

const NO_CUES: Cue[] = [];

export interface SubtitlesState {
  sources: SubtitleSource[];
  active: SubtitleSource | null;
  /** The source being read, so its row can show that it's working. */
  loading: string | null;
  cues: Cue[];
  /** Showing with the first, in another language. Never the same source, and never on its own. */
  second: SubtitleSource | null;
  secondLoading: string | null;
  secondCues: Cue[];
  /** Seconds added to the film's clock when finding a line. Both languages move together. */
  delay: number;
  problem: string | null;
  select: (source: SubtitleSource | null) => void;
  selectSecond: (source: SubtitleSource | null) => void;
  cycle: () => string;
  setDelay: (delay: number) => void;
  addFile: (file: File) => Promise<void>;
  addPath: (path: string) => void;
}

/** The subtitles a film has, and which of them are showing. */
export function useSubtitles(film: FilmSource): SubtitlesState {
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [sources, setSources] = useState<SubtitleSource[]>([]);
  const [delay, setDelay] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const { active, loading, cues, choose: show, abandon } = useCueTrack(setProblem);
  const {
    active: chosenSecond,
    loading: secondLoading,
    cues: chosenSecondCues,
    choose: showSecond,
    abandon: abandonSecond,
  } = useCueTrack(setProblem);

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
    abandonSecond();
    void (film.path ? findSubtitles(film.path) : Promise.resolve([])).then((found) => {
      if (run.cancelled) return;
      setLoadedFor(film.id);
      setSources(found);
      show(null);
      setDelay(0);
      const { subtitleLanguage, subtitleSecondLanguage } = usePrefs.getState();
      const first = found.find((source) => source.language === subtitleLanguage);
      if (first) choose(first, false);
      showSecond(secondSource(found, subtitleSecondLanguage, first ?? null));
    });
    return () => {
      run.cancelled = true;
    };
  }, [film, choose, show, abandon, showSecond, abandonSecond]);

  const add = useCallback(
    (source: SubtitleSource) => {
      setSources((known) =>
        known.some((other) => other.id === source.id)
          ? known
          : [...known, withDistinctLabel(source, known)],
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

  const selectSecond = useCallback(
    (source: SubtitleSource | null) => {
      usePrefs.getState().update({
        subtitleSecondLanguage: source ? (source.language ?? 'other') : 'off',
      });
      showSecond(source);
    },
    [showSecond],
  );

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

  // It stays chosen while hidden, and comes back when the first line moves off that language.
  const second = active && chosenSecond && chosenSecond.id !== active.id ? chosenSecond : null;

  return {
    sources: current,
    active,
    loading,
    cues,
    second,
    secondLoading,
    secondCues: second ? chosenSecondCues : NO_CUES,
    delay,
    problem,
    select,
    selectSecond,
    cycle,
    setDelay,
    addFile,
    addPath,
  };
}
