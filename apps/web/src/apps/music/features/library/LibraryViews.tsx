/** Every way of browsing the songs: My Music, all songs, albums, artists, favourites, history, search. */
import { ArrowLeft, Clock3, FolderOpen, Heart, Search as SearchIcon } from 'lucide-react';
import { useMemo } from 'react';

import type { MenuEntry } from '@/shell/menu/types';
import type { Track } from '@/stores/player';
import { launchApp } from '@/system/launch';

import { useCatalogue } from '../../shared/catalogue';
import { Cover } from '../../shared/covers/Cover';
import {
  describeTracks,
  filterTracks,
  groupAlbums,
  groupArtists,
  sortTracks,
  type Album,
  type Artist,
} from '../../shared/model';
import { goTo } from '../../shared/nav';
import { playInOrder, shufflePlay } from '../../shared/playback';
import { useMusicStore } from '../../shared/store';
import {
  EmptyState,
  LayoutToggle,
  PageHeader,
  PlayActions,
  SectionHeading,
  SortMenu,
} from '../../shared/ui/Page';
import { playlistEntries } from '../../shared/ui/songMenu';
import { SongList } from '../../shared/ui/SongList';
import { Spinner } from '../../shared/ui/Spinner';
import { CollectionGrid, CollectionTile, TrackGrid } from '../../shared/ui/TrackGrid';

import { AddMusicButton, AddMusicPanel } from './AddMusic';
import styles from './LibraryViews.module.css';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function useSorted(tracks: Track[]): Track[] {
  const sort = useMusicStore((s) => s.sort);
  return useMemo(() => sortTracks(tracks, sort.key, sort.descending), [tracks, sort]);
}

/** Songs as covers or a list, whichever the listener last picked. */
function Songs({ tracks, label }: { tracks: Track[]; label: string }) {
  const layout = useMusicStore((s) => s.layout);
  return layout === 'grid' ? (
    <TrackGrid tracks={tracks} label={label} />
  ) : (
    <SongList tracks={tracks} label={label} sortable />
  );
}

const SongTools = () => (
  <span className={styles.tools}>
    <SortMenu />
    <LayoutToggle />
  </span>
);

export function MineView() {
  const { local, folder, loading } = useCatalogue();
  const sorted = useSorted(local);
  if (loading && !local.length) {
    return (
      <div className={styles.loading}>
        <Spinner size={22} />
        Looking through your Music folder…
      </div>
    );
  }
  return (
    <>
      <PageHeader
        eyebrow="Your files"
        title="My Music"
        subtitle={local.length ? describeTracks(local) : 'Songs in your Music folder show up here'}
        actions={
          local.length ? (
            <PlayActions tracks={sorted}>
              <AddMusicButton folder={folder} />
              <button
                type="button"
                className={styles.tool}
                onClick={() => launchApp('files', { path: folder })}
              >
                <FolderOpen size={13} /> Open Folder
              </button>
            </PlayActions>
          ) : undefined
        }
      />
      {local.length ? (
        <>
          <SectionHeading tools={<SongTools />}>Songs</SectionHeading>
          <Songs tracks={sorted} label="My Music" />
          <p className={styles.dropHint}>Drop more songs anywhere in this window to add them.</p>
        </>
      ) : (
        <AddMusicPanel folder={folder} />
      )}
    </>
  );
}

export function SongsView() {
  const { all } = useCatalogue();
  const sorted = useSorted(all);
  return (
    <>
      <PageHeader
        title="Songs"
        subtitle={describeTracks(all)}
        actions={<PlayActions tracks={sorted} />}
      />
      <SectionHeading tools={<SongTools />}>All songs</SectionHeading>
      <Songs tracks={sorted} label="Songs" />
    </>
  );
}

function albumMenu(album: Album): MenuEntry[] {
  return [
    { label: 'Play', onSelect: () => playInOrder(album.tracks) },
    { label: 'Shuffle', onSelect: () => shufflePlay(album.tracks) },
    { type: 'separator' },
    { label: 'Add to Playlist', submenu: playlistEntries(album.tracks.map((t) => t.path)) },
  ];
}

function AlbumTile({ album }: { album: Album }) {
  const first = album.tracks[0];
  if (!first) return null;
  return (
    <CollectionTile
      track={first}
      name={album.name}
      detail={album.artist}
      onOpen={() => goTo({ kind: 'album', key: album.key })}
      onPlay={() => playInOrder(album.tracks)}
      menu={() => albumMenu(album)}
    />
  );
}

function artistMenu(artist: Artist): MenuEntry[] {
  return [
    { label: 'Play', onSelect: () => playInOrder(artist.tracks) },
    { label: 'Shuffle', onSelect: () => shufflePlay(artist.tracks) },
    { type: 'separator' },
    { label: 'Add to Playlist', submenu: playlistEntries(artist.tracks.map((t) => t.path)) },
  ];
}

function ArtistTile({ artist }: { artist: Artist }) {
  const first = artist.tracks[0];
  if (!first) return null;
  return (
    <CollectionTile
      track={first}
      name={artist.name}
      detail={count(artist.tracks.length, 'song', 'songs')}
      round
      onOpen={() => goTo({ kind: 'artist', name: artist.name })}
      onPlay={() => shufflePlay(artist.tracks)}
      menu={() => artistMenu(artist)}
    />
  );
}

export function AlbumsView() {
  const { all } = useCatalogue();
  const albums = useMemo(() => groupAlbums(all), [all]);
  return (
    <>
      <PageHeader title="Albums" subtitle={count(albums.length, 'album', 'albums')} />
      <CollectionGrid label="Albums">
        {albums.map((album) => (
          <AlbumTile key={album.key} album={album} />
        ))}
      </CollectionGrid>
    </>
  );
}

function BackButton({ to, label }: { to: Parameters<typeof goTo>[0]; label: string }) {
  return (
    <button type="button" className={styles.back} onClick={() => goTo(to)}>
      <ArrowLeft size={14} /> {label}
    </button>
  );
}

export function AlbumView({ albumKey }: { albumKey: string }) {
  const { all } = useCatalogue();
  const album = useMemo(() => groupAlbums(all).find((a) => a.key === albumKey), [all, albumKey]);
  const first = album?.tracks[0];
  if (!album || !first) {
    return <EmptyState title="This album is gone" />;
  }
  return (
    <>
      <BackButton to={{ kind: 'albums' }} label="Albums" />
      <PageHeader
        eyebrow="Album"
        title={album.name}
        subtitle={`${album.artist} · ${album.year ? `${album.year} · ` : ''}${describeTracks(album.tracks)}`}
        art={<Cover track={first} label={album.name} />}
        actions={<PlayActions tracks={album.tracks} />}
      />
      <SongList tracks={album.tracks} numbered label={album.name} />
    </>
  );
}

export function ArtistsView() {
  const { all } = useCatalogue();
  const artists = useMemo(() => groupArtists(all), [all]);
  return (
    <>
      <PageHeader title="Artists" subtitle={count(artists.length, 'artist', 'artists')} />
      <CollectionGrid label="Artists">
        {artists.map((artist) => (
          <ArtistTile key={artist.name} artist={artist} />
        ))}
      </CollectionGrid>
    </>
  );
}

export function ArtistView({ name }: { name: string }) {
  const { all } = useCatalogue();
  const tracks = useMemo(() => all.filter((t) => t.artist === name), [all, name]);
  const albums = useMemo(() => groupAlbums(tracks), [tracks]);
  const first = tracks[0];
  if (!first) {
    return <EmptyState title="No songs by this artist any more" />;
  }
  return (
    <>
      <BackButton to={{ kind: 'artists' }} label="Artists" />
      <PageHeader
        eyebrow="Artist"
        title={name}
        subtitle={describeTracks(tracks)}
        art={<Cover track={first} label={name} />}
        actions={<PlayActions tracks={tracks} />}
      />
      {albums.length > 1 && (
        <>
          <SectionHeading>Albums</SectionHeading>
          <CollectionGrid label="Albums">
            {albums.map((album) => (
              <AlbumTile key={album.key} album={album} />
            ))}
          </CollectionGrid>
          <SectionHeading>Songs</SectionHeading>
        </>
      )}
      <SongList tracks={tracks} label={name} />
    </>
  );
}

export function FavouritesView() {
  const { byPath } = useCatalogue();
  const favourites = useMusicStore((s) => s.favourites);
  const tracks = useMemo(
    () =>
      Object.entries(favourites)
        .sort(([, a], [, b]) => b - a)
        .map(([path]) => byPath.get(path))
        .filter((t): t is Track => t !== undefined),
    [favourites, byPath],
  );
  return (
    <>
      <PageHeader
        title="Favourites"
        subtitle={tracks.length ? describeTracks(tracks) : undefined}
        actions={tracks.length ? <PlayActions tracks={tracks} /> : undefined}
      />
      {tracks.length ? (
        <Songs tracks={tracks} label="Favourites" />
      ) : (
        <EmptyState icon={<Heart size={30} />} title="No favourites yet">
          <p>Press the heart beside a song and it’ll be kept here.</p>
        </EmptyState>
      )}
    </>
  );
}

const when = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

/** "2 hours ago", for headings over the history. */
export function playedAgo(at: number, now = Date.now()): string {
  const minutes = Math.round((at - now) / 60_000);
  if (Math.abs(minutes) < 60) return when.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return when.format(hours, 'hour');
  return when.format(Math.round(hours / 24), 'day');
}

export function RecentsView() {
  const { byPath } = useCatalogue();
  const recents = useMusicStore((s) => s.recents);
  const tracks = useMemo(
    () => recents.map((r) => byPath.get(r.path)).filter((t): t is Track => t !== undefined),
    [recents, byPath],
  );
  const latest = recents[0];
  return (
    <>
      <PageHeader
        title="Recently Played"
        subtitle={latest && tracks.length ? `Last song ${playedAgo(latest.at)}` : undefined}
        actions={tracks.length ? <PlayActions tracks={tracks} /> : undefined}
      />
      {tracks.length ? (
        <SongList tracks={tracks} label="Recently Played" />
      ) : (
        <EmptyState icon={<Clock3 size={30} />} title="Nothing played yet">
          <p>The songs you play show up here, newest first.</p>
        </EmptyState>
      )}
    </>
  );
}

export function SearchResults({ query }: { query: string }) {
  const { all } = useCatalogue();
  const needle = query.trim().toLowerCase();
  const songs = useMemo(() => filterTracks(all, query), [all, query]);
  const albums = useMemo(
    () => groupAlbums(all).filter((a) => a.name.toLowerCase().includes(needle)),
    [all, needle],
  );
  const artists = useMemo(
    () => groupArtists(all).filter((a) => a.name.toLowerCase().includes(needle)),
    [all, needle],
  );
  if (!songs.length && !albums.length && !artists.length) {
    return (
      <EmptyState icon={<SearchIcon size={30} />} title="Nothing matches">
        <p>Nothing in Driving Music or My Music matches “{query}”.</p>
      </EmptyState>
    );
  }
  return (
    <>
      <PageHeader title={`Results for “${query}”`} subtitle={describeTracks(songs)} />
      {artists.length > 0 && (
        <>
          <SectionHeading>Artists</SectionHeading>
          <CollectionGrid label="Artists">
            {artists.slice(0, 12).map((artist) => (
              <ArtistTile key={artist.name} artist={artist} />
            ))}
          </CollectionGrid>
        </>
      )}
      {albums.length > 0 && (
        <>
          <SectionHeading>Albums</SectionHeading>
          <CollectionGrid label="Albums">
            {albums.slice(0, 12).map((album) => (
              <AlbumTile key={album.key} album={album} />
            ))}
          </CollectionGrid>
        </>
      )}
      {songs.length > 0 && (
        <>
          <SectionHeading>Songs</SectionHeading>
          <SongList tracks={songs} label="Results" />
        </>
      )}
    </>
  );
}
