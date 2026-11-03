import { ChevronLeft, Disc3, FolderOpen, Mic2, Music2, Play, Search, Shuffle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import {
  currentTrack,
  next,
  playTracks,
  previous,
  setRepeat,
  setVolume,
  stop,
  togglePlay,
  toggleShuffle,
  usePlayerStore,
  type Track,
} from '@/stores/player';
import { useSessionStore } from '@/stores/session';
import { draggedPaths, carriesFiles } from '@/system/fs/dnd';
import { importFiles, reportError, transfer, trash } from '@/system/fs/operations';
import { dirname } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';

import { Artwork, PlayerBar, SongTable } from './components';
import { isAudioFile, loadTrack, useMusicLibrary } from './features/library/library';
import {
  describeTracks,
  filterTracks,
  groupAlbums,
  groupArtists,
  sortTracks,
  type Album,
  type SortKey,
} from './shared/model';
import styles from './Music.module.css';
import { createSampleSongs } from './features/library/samples';

type View =
  | { kind: 'songs' }
  | { kind: 'albums' }
  | { kind: 'album'; key: string }
  | { kind: 'artists'; name: string | null };

const SECTIONS = [
  { kind: 'songs', label: 'Songs', icon: Music2 },
  { kind: 'albums', label: 'Albums', icon: Disc3 },
  { kind: 'artists', label: 'Artists', icon: Mic2 },
] as const;

function shufflePlay(tracks: Track[]): void {
  if (!tracks.length) return;
  if (!usePlayerStore.getState().shuffle) toggleShuffle();
  playTracks(tracks, Math.floor(Math.random() * tracks.length));
}

/** The Play button: from the top, in order. */
function playInOrder(tracks: Track[]): void {
  if (usePlayerStore.getState().shuffle) toggleShuffle();
  playTracks(tracks, 0);
}

export default function MusicApp({ args }: AppProps) {
  const window = useWindow();
  const user = useSessionStore((s) => s.user);
  const home = user === 'root' ? '/root' : `/home/${user}`;
  const library = useMusicLibrary(home);
  const [view, setView] = useState<View>({ kind: 'songs' });
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({
    key: 'title',
    descending: false,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState<{ done: number; total: number } | null>(null);
  const [dropping, setDropping] = useState(false);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const status = usePlayerStore((s) => s.status);
  const hasTrack = usePlayerStore((s) => currentTrack(s) !== null);

  // Files opened from elsewhere arrive as `args.path`, also while running.
  // Each new args object is a new request, even for the same file.
  const [seenArgs, setSeenArgs] = useState(args);
  const [request, setRequest] = useState(() =>
    typeof args?.path === 'string' ? { path: args.path } : null,
  );
  if (args !== seenArgs) {
    setSeenArgs(args);
    setRequest(typeof args?.path === 'string' ? { path: args.path } : null);
  }
  const handled = useRef<object | null>(null);

  const albums = useMemo(() => groupAlbums(library.tracks), [library.tracks]);
  const artists = useMemo(() => groupArtists(library.tracks), [library.tracks]);
  const songs = useMemo(
    () => sortTracks(filterTracks(library.tracks, query), sort.key, sort.descending),
    [library.tracks, query, sort],
  );

  useEffect(() => {
    if (!request || library.loading || handled.current === request) return;
    handled.current = request;
    const inLibrary = library.tracks.find((t) => t.path === request.path);
    if (inLibrary) {
      // Play the rest of its album along with it.
      const album = albums.find((a) => a.tracks.includes(inLibrary));
      const tracks = album?.tracks ?? [inLibrary];
      playTracks(tracks, tracks.indexOf(inLibrary));
      return;
    }
    void loadTrack(request.path).then((track) => {
      if (track) playTracks([track], 0);
      else reportError('Couldn’t open the song', new Error('The file could not be found.'));
    });
  }, [request, library.loading, library.tracks, albums]);

  // Quitting Music stops the music.
  useEffect(() => () => stop('music'), []);

  useEffect(() => {
    window.setTitle('Music');
  }, [window]);

  const createSamples = () => {
    if (creating) return;
    setCreating({ done: 0, total: 3 });
    void createSampleSongs(library.folder, (done, total) => setCreating({ done, total }))
      .catch((error: unknown) => reportError('Couldn’t create the sample songs', error))
      .finally(() => setCreating(null));
  };

  const songMenu = (event: React.MouseEvent, list: Track[], index: number) => {
    const track = list[index];
    if (!track) return;
    const entries: MenuEntry[] = [
      { label: 'Play', onSelect: () => playTracks(list, index) },
      { label: 'Show in Files', onSelect: () => launchApp('files', { path: dirname(track.path) }) },
      { type: 'separator' },
      {
        label: 'Move to Trash',
        danger: true,
        onSelect: () => {
          if (currentTrack()?.path === track.path) stop();
          void trash([track.path]);
        },
      },
    ];
    openContextMenu(event, entries);
  };

  const onSort = (key: SortKey) =>
    setSort((s) => ({ key, descending: s.key === key ? !s.descending : false }));

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'File',
        entries: [
          {
            label: creating ? 'Creating Sample Songs…' : 'Create Sample Songs',
            disabled: creating !== null,
            onSelect: createSamples,
          },
          {
            label: 'Show Music Folder in Files',
            onSelect: () => launchApp('files', { path: library.folder }),
          },
        ],
      },
      {
        label: 'View',
        entries: SECTIONS.map((section, i) => ({
          label: section.label,
          shortcut: `⌥${i + 1}`,
          checked:
            view.kind === section.kind || (section.kind === 'albums' && view.kind === 'album'),
          onSelect: () => {
            setQuery('');
            setView(
              section.kind === 'artists' ? { kind: 'artists', name: null } : { kind: section.kind },
            );
          },
        })),
      },
      {
        label: 'Controls',
        entries: [
          {
            label: status === 'playing' ? 'Pause' : 'Play',
            shortcut: 'Space',
            disabled: !hasTrack,
            onSelect: togglePlay,
          },
          { label: 'Next', shortcut: '⌥→', disabled: !hasTrack, onSelect: next },
          { label: 'Previous', shortcut: '⌥←', disabled: !hasTrack, onSelect: previous },
          { type: 'separator' },
          { label: 'Shuffle', checked: shuffle, onSelect: toggleShuffle },
          {
            label: 'Repeat',
            submenu: (['off', 'all', 'one'] as const).map((mode) => ({
              label: mode === 'off' ? 'Off' : mode === 'all' ? 'All' : 'One',
              checked: repeat === mode,
              onSelect: () => setRepeat(mode),
            })),
          },
          { type: 'separator' },
          {
            label: 'Increase Volume',
            shortcut: '⌥↑',
            onSelect: () => setVolume(usePlayerStore.getState().volume + 0.1),
          },
          {
            label: 'Decrease Volume',
            shortcut: '⌥↓',
            onSelect: () => setVolume(usePlayerStore.getState().volume - 0.1),
          },
        ],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [creating, library.folder, view.kind, status, hasTrack, shuffle, repeat],
  );
  useAppMenus(window.id, menus);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select')) return;
    const code = event.code;
    if (code === 'Space' && !target.closest('button') && !event.altKey) togglePlay();
    else if (event.altKey && code === 'ArrowRight') next();
    else if (event.altKey && code === 'ArrowLeft') previous();
    else if (event.altKey && code === 'ArrowUp') setVolume(usePlayerStore.getState().volume + 0.1);
    else if (event.altKey && code === 'ArrowDown')
      setVolume(usePlayerStore.getState().volume - 0.1);
    else if (event.altKey && /^Digit[123]$/.test(code)) {
      const section = SECTIONS[Number(code.slice(5)) - 1];
      if (!section) return;
      setQuery('');
      setView(
        section.kind === 'artists' ? { kind: 'artists', name: null } : { kind: section.kind },
      );
    } else return;
    event.preventDefault();
  };

  const onDrop = async (data: DataTransfer) => {
    const paths = draggedPaths(data);
    if (paths) {
      const audio = paths.filter((p) => isAudioFile(p));
      if (audio.length) await transfer(audio, library.folder, 'copy');
    } else {
      const files = [...data.files].filter((f) => isAudioFile(f.name));
      if (files.length) await importFiles(files, library.folder);
    }
  };

  const empty = !library.loading && library.tracks.length === 0;
  const activeSection = view.kind === 'album' ? 'albums' : view.kind;

  let content: React.ReactNode;
  if (empty) {
    content = (
      <div className={styles.empty}>
        <Music2 size={44} strokeWidth={1.5} />
        <h2>No Music Yet</h2>
        <p>
          Add songs to the Music folder or drop audio files here. MP3, AAC, Ogg, Opus, FLAC and WAV
          files are supported.
        </p>
        <div className={styles.emptyButtons}>
          <button type="button" data-primary onClick={createSamples} disabled={creating !== null}>
            {creating
              ? `Creating songs… ${creating.done}/${creating.total}`
              : 'Create Sample Songs'}
          </button>
          <button type="button" onClick={() => launchApp('files', { path: library.folder })}>
            <FolderOpen size={14} /> Open Music Folder
          </button>
        </div>
      </div>
    );
  } else if (query || view.kind === 'songs') {
    content = (
      <>
        <ContentHeader
          title={query ? `Results for “${query}”` : 'Songs'}
          subtitle={describeTracks(songs)}
          onPlay={() => playInOrder(songs)}
          onShuffle={() => shufflePlay(songs)}
          disabled={!songs.length}
        />
        <SongTable
          tracks={songs}
          sort={sort}
          onSort={onSort}
          selected={selected}
          onSelect={setSelected}
          onPlay={(index) => playTracks(songs, index)}
          onContextMenu={(event, _track, index) => songMenu(event, songs, index)}
        />
      </>
    );
  } else if (view.kind === 'albums') {
    content = (
      <>
        <ContentHeader
          title="Albums"
          subtitle={`${albums.length} ${albums.length === 1 ? 'album' : 'albums'}`}
        />
        <div className={styles.albumGrid}>
          {albums.map((album) => (
            <button
              key={album.key}
              type="button"
              className={styles.albumCard}
              onClick={() => setView({ kind: 'album', key: album.key })}
              onContextMenu={(event) =>
                openContextMenu(event, [
                  { label: 'Play', onSelect: () => playInOrder(album.tracks) },
                  { label: 'Shuffle', onSelect: () => shufflePlay(album.tracks) },
                ])
              }
            >
              <Artwork
                src={album.artwork}
                name={album.name}
                size={148}
                className={styles.albumArt}
              />
              <strong>{album.name}</strong>
              <span>{album.artist}</span>
            </button>
          ))}
        </div>
      </>
    );
  } else if (view.kind === 'album') {
    const album = albums.find((a) => a.key === view.key);
    content = album ? (
      <AlbumDetail
        album={album}
        selected={selected}
        onSelect={setSelected}
        onBack={() => setView({ kind: 'albums' })}
        onContextMenu={songMenu}
      />
    ) : (
      <ContentHeader title="Album not found" subtitle="" />
    );
  } else {
    const artist = artists.find((a) => a.name === view.name) ?? artists[0];
    content = (
      <div className={styles.artists}>
        <div className={styles.artistList} role="listbox" aria-label="Artists">
          {artists.map((a) => (
            <button
              key={a.name}
              type="button"
              role="option"
              aria-selected={a === artist}
              onClick={() => setView({ kind: 'artists', name: a.name })}
            >
              <Artwork
                src={a.tracks.find((t) => t.artwork)?.artwork}
                name={a.name}
                size={28}
                className={styles.artistAvatar}
              />
              {a.name}
            </button>
          ))}
        </div>
        {artist && (
          <div className={styles.artistSongs}>
            <ContentHeader
              title={artist.name}
              subtitle={describeTracks(artist.tracks)}
              onPlay={() => playInOrder(artist.tracks)}
              onShuffle={() => shufflePlay(artist.tracks)}
            />
            <SongTable
              tracks={artist.tracks}
              hide={['artist']}
              selected={selected}
              onSelect={setSelected}
              onPlay={(index) => playTracks(artist.tracks, index)}
              onContextMenu={(event, _track, index) => songMenu(event, artist.tracks, index)}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={styles.music}
      data-dropping={dropping || undefined}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onDragOver={(event) => {
        if (!carriesFiles(event.dataTransfer)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={(event) => {
        if (!carriesFiles(event.dataTransfer)) return;
        event.preventDefault();
        setDropping(false);
        void onDrop(event.dataTransfer);
      }}
    >
      <aside className={styles.sidebar}>
        <div
          className={styles.sidebarTop}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) window.startDrag(event);
          }}
        />
        <label className={styles.search}>
          <Search size={13} />
          <input
            type="search"
            aria-label="Search music"
            placeholder="Search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setQuery('');
            }}
          />
        </label>
        <div className={styles.sectionTitle}>Library</div>
        <nav className={styles.sections}>
          {SECTIONS.map(({ kind, label, icon: Icon }) => (
            <button
              key={kind}
              type="button"
              aria-current={!query && activeSection === kind ? 'page' : undefined}
              onClick={() => {
                setQuery('');
                setView(kind === 'artists' ? { kind: 'artists', name: null } : { kind });
              }}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <main className={styles.main}>
        <div
          className={styles.toolbar}
          onPointerDown={(event) => {
            if (!(event.target as HTMLElement).closest('button, input')) window.startDrag(event);
          }}
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button, input')) window.toggleMaximize();
          }}
        >
          <PlayerBar />
        </div>
        {!empty && (
          <div className={styles.narrowBar}>
            <div className={styles.tabs} role="tablist">
              {SECTIONS.map(({ kind, label }) => (
                <button
                  key={kind}
                  type="button"
                  role="tab"
                  aria-selected={!query && activeSection === kind}
                  onClick={() => {
                    setQuery('');
                    setView(kind === 'artists' ? { kind: 'artists', name: null } : { kind });
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className={`${styles.search} ${styles.narrowSearch}`}>
              <Search size={13} />
              <input
                type="search"
                aria-label="Search music"
                placeholder="Search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setQuery('');
                }}
              />
            </label>
          </div>
        )}
        <div className={styles.content}>{library.loading ? null : content}</div>
      </main>
    </div>
  );
}

function ContentHeader({
  title,
  subtitle,
  onPlay,
  onShuffle,
  disabled,
}: {
  title: string;
  subtitle: string;
  onPlay?: () => void;
  onShuffle?: () => void;
  disabled?: boolean;
}) {
  return (
    <header className={styles.contentHeader}>
      <div>
        <h1>{title}</h1>
        {subtitle && <span>{subtitle}</span>}
      </div>
      {onPlay && (
        <div className={styles.headerButtons}>
          <button type="button" data-primary onClick={onPlay} disabled={disabled}>
            <Play size={13} fill="currentColor" /> Play
          </button>
          <button type="button" onClick={onShuffle} disabled={disabled}>
            <Shuffle size={13} /> Shuffle
          </button>
        </div>
      )}
    </header>
  );
}

function AlbumDetail({
  album,
  selected,
  onSelect,
  onBack,
  onContextMenu,
}: {
  album: Album;
  selected: string | null;
  onSelect: (path: string) => void;
  onBack: () => void;
  onContextMenu: (event: React.MouseEvent, list: Track[], index: number) => void;
}) {
  const various = new Set(album.tracks.map((t) => t.artist)).size > 1;
  const meta = [album.genre, album.year].filter(Boolean).join(' · ');
  return (
    <>
      <button type="button" className={styles.back} onClick={onBack}>
        <ChevronLeft size={15} /> Albums
      </button>
      <div className={styles.albumHeader}>
        <Artwork src={album.artwork} name={album.name} size={160} className={styles.albumArt} />
        <div className={styles.albumInfo}>
          <h1>{album.name}</h1>
          <h2>{album.artist}</h2>
          {meta && <span>{meta}</span>}
          <span>{describeTracks(album.tracks)}</span>
          <div className={styles.headerButtons}>
            <button type="button" data-primary onClick={() => playInOrder(album.tracks)}>
              <Play size={13} fill="currentColor" /> Play
            </button>
            <button type="button" onClick={() => shufflePlay(album.tracks)}>
              <Shuffle size={13} /> Shuffle
            </button>
          </div>
        </div>
      </div>
      <SongTable
        tracks={album.tracks}
        showNumbers
        hide={various ? ['album'] : ['album', 'artist']}
        selected={selected}
        onSelect={onSelect}
        onPlay={(index) => playTracks(album.tracks, index)}
        onContextMenu={(event, _track, index) => onContextMenu(event, album.tracks, index)}
      />
    </>
  );
}
