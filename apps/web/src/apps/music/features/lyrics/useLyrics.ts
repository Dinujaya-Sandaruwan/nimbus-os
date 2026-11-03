import { useEffect, useState } from 'react';

import { fs } from '@/system/fs';

import { lrcPath, parseLrc, type Lyrics } from './lrc';

/** The lyrics beside a song, or null when there's no such file. */
export function useLyrics(path: string | null | undefined): Lyrics | null {
  const [found, setFound] = useState<{ path: string; lyrics: Lyrics } | null>(null);
  useEffect(() => {
    const file = path ? lrcPath(path) : null;
    if (!path || !file) return;
    let current = true;
    fs.readText(file).then(
      (text) => {
        if (current) setFound({ path, lyrics: parseLrc(text) });
      },
      () => {
        // No file beside the song: this song just has no lyrics.
      },
    );
    return () => {
      current = false;
    };
  }, [path]);
  return found && found.path === path && found.lyrics.lines.length ? found.lyrics : null;
}
