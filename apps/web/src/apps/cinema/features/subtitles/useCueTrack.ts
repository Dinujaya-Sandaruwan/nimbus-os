import { useCallback, useRef, useState } from 'react';

import type { Cue } from './parse';
import { readCues, type SubtitleSource } from './tracks';

export interface CueTrack {
  active: SubtitleSource | null;
  /** The source being read, so its row can show that it's working. */
  loading: string | null;
  cues: Cue[];
  choose: (source: SubtitleSource | null) => void;
  /** Ignores any read still under way. */
  abandon: () => void;
}

/** One subtitle source being read and shown. */
export function useCueTrack(onProblem: (problem: string | null) => void): CueTrack {
  const [active, setActive] = useState<SubtitleSource | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [cues, setCues] = useState<Cue[]>([]);
  /** The latest ask wins when two reads overlap. */
  const latest = useRef(0);

  const choose = useCallback(
    (source: SubtitleSource | null) => {
      const ask = ++latest.current;
      onProblem(null);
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
            onProblem(`No subtitles could be read from ${source.label}.`);
            setLoading(null);
            return;
          }
          setActive(source);
          setCues(read);
          setLoading(null);
        })
        .catch((error: unknown) => {
          if (ask !== latest.current) return;
          onProblem(error instanceof Error ? error.message : String(error));
          setLoading(null);
        });
    },
    [onProblem],
  );

  const abandon = useCallback(() => {
    latest.current++;
  }, []);

  return { active, loading, cues, choose, abandon };
}
