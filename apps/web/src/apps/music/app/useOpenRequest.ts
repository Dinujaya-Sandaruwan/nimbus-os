/** Files opened from elsewhere arrive as `args.path`, also while Music is running. */
import { useEffect, useRef, useState } from 'react';

import { notify } from '@/stores/notifications';
import {
  currentTrack,
  jumpTo,
  playNext,
  playTracks,
  togglePlay,
  usePlayerStore,
  type Track,
} from '@/stores/player';
import { basename } from '@/system/fs/paths';
import { reportError } from '@/system/fs/operations';

import { loadTrack } from '../features/library/library';
import { canDecode } from '../features/library/probe';
import type { Catalogue } from '../shared/catalogue';
import { groupAlbums } from '../shared/model';
import { whileFlashing } from '../shared/nav';
import { playOptions } from '../shared/playback';

const requestFrom = (args: Record<string, unknown> | undefined) =>
  typeof args?.path === 'string' ? { path: args.path } : null;

/** Nothing is waiting to be lost, so the song and the rest of its album become the queue. */
function startFresh(track: Track, local: Track[]): void {
  const album = groupAlbums(local).find((a) => a.tracks.includes(track));
  const tracks = album?.tracks ?? [track];
  playTracks(tracks, tracks.indexOf(track), playOptions());
}

/**
 * Plays the song now, with the queue waiting behind it and the old song one
 * press of Previous away. A file that won't play leaves all of that alone.
 */
async function playInQueue(track: Track, stillWanted: () => boolean): Promise<void> {
  if (currentTrack()?.path === track.path) {
    if (usePlayerStore.getState().status === 'paused') togglePlay();
    return;
  }
  const playable = await canDecode(track.path);
  if (!stillWanted()) return;
  if (!playable) {
    notify({
      appId: 'music',
      title: 'Can’t play this song',
      body: `“${track.title}” could not be played. It may be damaged or in an unsupported format.`,
    });
    return;
  }
  const { position } = usePlayerStore.getState();
  playNext([track]);
  jumpTo(position + 1);
}

async function open(path: string, local: Track[], stillWanted: () => boolean): Promise<void> {
  const track = local.find((t) => t.path === path) ?? (await loadTrack(path));
  if (!stillWanted()) return;
  if (!track) {
    reportError('Couldn’t open the song', new Error('The file could not be found.'));
    return;
  }
  const keepQueue = usePlayerStore.getState().owner === 'music' && currentTrack() !== null;
  if (keepQueue) await playInQueue(track, stillWanted);
  else startFresh(track, local);
}

/** Each new args object is a new request, even for the same file. The latest one wins. */
export function useOpenRequest(
  args: Record<string, unknown> | undefined,
  catalogue: Catalogue,
): void {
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
    const stillWanted = () => handled.current === request;
    void whileFlashing(
      `Opening ${basename(request.path)}…`,
      open(request.path, local, stillWanted),
    );
  }, [request, loading, local]);
}
