/** What a song's context menu and "more" button offer. */
import type { MenuEntry } from '@/shell/menu/types';
import { addToQueue, currentTrack, playNext, stop, type Track } from '@/stores/player';
import { trash } from '@/system/fs/operations';
import { dirname } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';

import { albumKeyOf } from '../model';
import { flash, goTo, setRenaming } from '../nav';
import { playList } from '../playback';
import { addToPlaylist, createPlaylist, toggleFavourite, useMusicStore } from '../store';
import { streamId, youTubeUrl } from '../types';

const plural = (count: number) => `${count} ${count === 1 ? 'song' : 'songs'}`;

export function playlistEntries(paths: string[]): MenuEntry[] {
  const { playlists } = useMusicStore.getState();
  return [
    {
      label: 'New Playlist',
      onSelect: () => {
        const playlist = createPlaylist(undefined, paths);
        goTo({ kind: 'playlist', id: playlist.id });
        setRenaming(playlist.id);
      },
    },
    ...(playlists.length ? [{ type: 'separator' } as const] : []),
    ...playlists.map((playlist) => ({
      label: playlist.name,
      onSelect: () => {
        const added = addToPlaylist(playlist.id, paths);
        flash(added ? `Added ${plural(added)} to ${playlist.name}` : `Already on ${playlist.name}`);
      },
    })),
  ];
}

export function songMenu(track: Track, list: Track[], index: number, extra: MenuEntry[] = []) {
  const favourite = useMusicStore.getState().favourites[track.path] !== undefined;
  const video = streamId(track);
  const entries: MenuEntry[] = [
    { label: 'Play', onSelect: () => playList(list, index) },
    {
      label: 'Play Next',
      disabled: !currentTrack(),
      onSelect: () => {
        playNext([track]);
        flash(`${track.title} plays next`);
      },
    },
    {
      label: 'Add to Queue',
      disabled: !currentTrack(),
      onSelect: () => {
        addToQueue([track]);
        flash(`${track.title} added to the queue`);
      },
    },
    { type: 'separator' },
    { label: 'Add to Playlist', submenu: playlistEntries([track.path]) },
    {
      label: favourite ? 'Remove from Favourites' : 'Add to Favourites',
      onSelect: () => toggleFavourite(track.path),
    },
    ...extra,
    { type: 'separator' },
    {
      label: 'Go to Album',
      onSelect: () => goTo({ kind: 'album', key: albumKeyOf(track) }),
    },
    {
      label: 'Go to Artist',
      onSelect: () => goTo({ kind: 'artist', name: track.artist }),
    },
  ];
  if (video) {
    entries.push({
      label: 'Open on YouTube',
      onSelect: () => window.open(youTubeUrl(video), '_blank', 'noopener,noreferrer'),
    });
  } else {
    entries.push(
      {
        label: 'Show in Files',
        onSelect: () => launchApp('files', { path: dirname(track.path) }),
      },
      { type: 'separator' },
      {
        label: 'Move to Trash',
        danger: true,
        onSelect: () => {
          if (currentTrack()?.path === track.path) stop();
          void trash([track.path]);
        },
      },
    );
  }
  return entries;
}
