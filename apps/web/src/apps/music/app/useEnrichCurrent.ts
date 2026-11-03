/** Gives the current song a picture if it has none, so the system's media controls have one too. */
import { useEffect } from 'react';

import { currentTrack, updateTracks, usePlayerStore, type Track } from '@/stores/player';

import { generatedCover } from '../shared/covers/generated';
import { lookupCover } from '../shared/covers/lookup';
import { isStream } from '../shared/types';

export function useEnrichCurrent(): void {
  const track = usePlayerStore((s) => (s.owner === 'music' ? currentTrack(s) : null));
  const path = track?.path;
  const bare = track && !track.artwork && !isStream(track) ? track : null;

  useEffect(() => {
    if (!bare) return;
    let current = true;
    const fill = (artwork: string) => {
      const replacement: Track = { ...bare, artwork };
      updateTracks(new Map([[bare.path, replacement]]));
    };
    void lookupCover({ title: bare.title, artist: bare.artist, album: bare.album }).then((url) => {
      if (current) fill(url ?? generatedCover(bare.title, bare.artist));
    });
    return () => {
      current = false;
    };
    // The song is the same song while only its picture changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, bare === null]);
}
