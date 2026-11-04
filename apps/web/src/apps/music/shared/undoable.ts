/** The one-click actions that lose a lot, each with a moment to take them back. */
import { clearUpcoming, usePlayerStore } from '@/stores/player';

import { flash, flashUndo, goTo, useNavStore } from './nav';
import { deletePlaylist, restorePlaylist, useMusicStore } from './store';

export function deletePlaylistWithUndo(id: string): void {
  const { playlists } = useMusicStore.getState();
  const at = playlists.findIndex((p) => p.id === id);
  const playlist = playlists[at];
  if (!playlist) return;
  const { view } = useNavStore.getState();
  const wasOpen = view.kind === 'playlist' && view.id === id;
  deletePlaylist(id);
  if (wasOpen) goTo({ kind: 'songs' });
  flashUndo(`Deleted “${playlist.name}”`, () => {
    restorePlaylist(playlist, at);
    if (wasOpen) goTo(view);
  });
}

export function clearUpNextWithUndo(): void {
  const { order, position } = usePlayerStore.getState();
  const count = order.length - position - 1;
  const restore = clearUpcoming();
  flashUndo(`Cleared ${count === 1 ? '1 song' : `${count} songs`} from Up Next`, () => {
    if (!restore()) flash('That queue has been replaced, so it can’t come back');
  });
}
