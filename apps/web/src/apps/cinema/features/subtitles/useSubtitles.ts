import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { FilmSource } from '../../shared/film';
import { usePrefs } from '../../shared/prefs';

import type { Cue } from './parse';
import {
  findSubtitles,
  readCues,
  sourceFromFile,
  sourceFromPath,
  type SubtitleSource,
} from './tracks';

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
  const [active, setActive] = useState<SubtitleSource | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [cues, setCues] = useState<Cue[]>([]);
  const [delay, setDelay] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  /** The latest ask wins when two reads overlap. */
  const latest = useRef(0);

  const choose = useCallback((source: SubtitleSource | null, remember: boolean) => {
    const ask = ++latest.current;
    setProblem(null);
    if (remember) {
      usePrefs.getState().update({
        subtitleLanguage: source ? (source.language ?? 'other') : 'off',
      });
    }
    if (!source) {
      setActive(null);
      setCues([]);
      setLoading(null);
      return;
    }
    setLoading(source.id);
    void readCues(source)
      .then((read) => {
        if (ask !== latest.current) return;
        if (read.length === 0) {
          setProblem(`No subtitles could be read from ${source.label}.`);
          setLoading(null);
          return;
        }
        setActive(source);
        setCues(read);
        setLoading(null);
      })
      .catch((error: unknown) => {
        if (ask !== latest.current) return;
        setProblem(error instanceof Error ? error.message : String(error));
        setLoading(null);
      });
  }, []);

  useEffect(() => {
    const run = { cancelled: false };
    latest.current++;
    void (film.path ? findSubtitles(film.path) : Promise.resolve([])).then((found) => {
      if (run.cancelled) return;
      setLoadedFor(film.id);
      setSources(found);
      setActive(null);
      setCues([]);
      setDelay(0);
      setProblem(null);
      setLoading(null);
      const wanted = usePrefs.getState().subtitleLanguage;
      const first = found.find((source) => source.language === wanted);
      if (first) choose(first, false);
    });
    return () => {
      run.cancelled = true;
    };
  }, [film, choose]);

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
