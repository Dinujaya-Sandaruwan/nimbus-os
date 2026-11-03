/** Files opened from elsewhere arrive as `args.path`, also while Music is running. */
import { useEffect, useRef, useState } from 'react';

import { playTracks } from '@/stores/player';
import { reportError } from '@/system/fs/operations';

import { loadTrack } from '../features/library/library';
import type { Catalogue } from '../shared/catalogue';
import { groupAlbums } from '../shared/model';
import { playOptions } from '../shared/playback';

const requestFrom = (args: Record<string, unknown> | undefined) =>
  typeof args?.path === 'string' ? { path: args.path } : null;

/** Each new args object is a new request, even for the same file. Says if there was one at all. */
export function useOpenRequest(
  args: Record<string, unknown> | undefined,
  catalogue: Catalogue,
): boolean {
  const [seenArgs, setSeenArgs] = useState(args);
  const [request, setRequest] = useState(() => requestFrom(args));
  if (args !== seenArgs) {
    setSeenArgs(args);
    setRequest(requestFrom(args));
  }
  const handled = useRef<object | null>(null);
  const { loading, local } = catalogue;

  useEffect(() => {
    if (!request || loading || handled.current === request) return;
    handled.current = request;
    const inLibrary = local.find((t) => t.path === request.path);
    if (inLibrary) {
      // Play the rest of its album along with it, in order.
      const album = groupAlbums(local).find((a) => a.tracks.includes(inLibrary));
      const tracks = album?.tracks ?? [inLibrary];
      playTracks(tracks, tracks.indexOf(inLibrary), playOptions());
      return;
    }
    void loadTrack(request.path).then((track) => {
      if (track) playTracks([track], 0, playOptions());
      else reportError('Couldn’t open the song', new Error('The file could not be found.'));
    });
  }, [request, loading, local]);

  return request !== null;
}
