/** One of the listener's playlists: rename it, reorder it, or take songs off. */
import { ListMusic, Trash2 } from 'lucide-react';
import { useCallback, useMemo, useRef, useState, useEffect } from 'react';

import type { MenuEntry } from '@/shell/menu/types';
import type { Track } from '@/stores/player';

import { useCatalogue } from '../../shared/catalogue';
import { Cover } from '../../shared/covers/Cover';
import { describeTracks } from '../../shared/model';
import { goTo, setRenaming, useNavStore } from '../../shared/nav';
import {
  deletePlaylist,
  movePlaylistSong,
  removeFromPlaylist,
  renamePlaylist,
  useMusicStore,
} from '../../shared/store';
import { EmptyState, PageHeader, PlayActions } from '../../shared/ui/Page';
import { SongList } from '../../shared/ui/SongList';

import styles from './PlaylistView.module.css';

/** Goes in place of the heading; Enter or leaving keeps the name, Esc doesn't. */
function NameEditor({ id, name }: { id: string; name: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(name);
  const cancelled = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <input
      ref={input}
      className={styles.nameEditor}
      aria-label="Playlist name"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => {
        if (!cancelled.current) renamePlaylist(id, value);
        setRenaming(null);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') event.currentTarget.blur();
        else if (event.key === 'Escape') {
          cancelled.current = true;
          event.currentTarget.blur();
        }
      }}
    />
  );
}

export function PlaylistView({ id }: { id: string }) {
  const playlist = useMusicStore((s) => s.playlists.find((p) => p.id === id));
  const renaming = useNavStore((s) => s.renaming === id);
  const { byPath } = useCatalogue();
  const paths = playlist?.paths;
  const tracks = useMemo(
    () => (paths ?? []).map((path) => byPath.get(path)).filter((t): t is Track => t !== undefined),
    [paths, byPath],
  );

  const onReorder = useCallback(
    (from: number, to: number) => {
      // Songs that are gone aren't shown, so go by path rather than by row.
      const moved = tracks[from];
      const target = tracks[to];
      if (!moved || !target || !paths) return;
      movePlaylistSong(id, paths.indexOf(moved.path), paths.indexOf(target.path));
    },
    [id, paths, tracks],
  );
  const extraMenu = useCallback(
    (track: Track): MenuEntry[] => [
      { label: 'Remove from This Playlist', onSelect: () => removeFromPlaylist(id, track.path) },
    ],
    [id],
  );

  if (!playlist) {
    return <EmptyState title="This playlist is gone" />;
  }

  const first = tracks[0];
  return (
    <>
      <PageHeader
        eyebrow="Playlist"
        title={
          renaming ? (
            <NameEditor id={id} name={playlist.name} />
          ) : (
            <span
              className={styles.name}
              title="Double-click to rename"
              onDoubleClick={() => setRenaming(id)}
            >
              {playlist.name}
            </span>
          )
        }
        subtitle={tracks.length ? describeTracks(tracks) : 'No songs yet'}
        art={
          first ? (
            <Cover track={first} />
          ) : (
            <Cover track={{ title: playlist.name, artist: '', album: '' }} offline />
          )
        }
        actions={
          <PlayActions tracks={tracks}>
            <button type="button" className={styles.tool} onClick={() => setRenaming(id)}>
              Rename
            </button>
            <button
              type="button"
              className={styles.tool}
              onClick={() => {
                deletePlaylist(id);
                goTo({ kind: 'songs' });
              }}
            >
              <Trash2 size={13} />
              Delete
            </button>
          </PlayActions>
        }
      />
      {tracks.length ? (
        <SongList
          tracks={tracks}
          label={playlist.name}
          onReorder={onReorder}
          extraMenu={extraMenu}
        />
      ) : (
        <EmptyState icon={<ListMusic size={30} />} title="Nothing here yet">
          <p>Right-click any song and choose Add to Playlist.</p>
        </EmptyState>
      )}
    </>
  );
}
