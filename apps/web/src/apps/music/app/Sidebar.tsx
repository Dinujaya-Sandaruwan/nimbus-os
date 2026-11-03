/** Where everything is: the two sources, the library, and the listener's playlists. */
import { ListMusic, Plus } from 'lucide-react';

import { openContextMenu } from '@/shell/menu/context-menu';
import { useWindow } from '@/shell/window/WindowContext';

import { AddMusicButton } from '../features/library/AddMusic';
import { goTo, sectionOf, setRenaming, useNavStore } from '../shared/nav';
import { createPlaylist, deletePlaylist, useMusicStore } from '../shared/store';

import { SECTIONS } from './sections';
import styles from './Sidebar.module.css';

function SectionLinks({ group }: { group: 'listen' | 'library' }) {
  const view = useNavStore((s) => s.view);
  const query = useNavStore((s) => s.query);
  const section = sectionOf(view);
  return (
    <>
      {SECTIONS.filter((item) => item.group === group).map((item) => (
        <button
          key={item.kind}
          type="button"
          className={styles.link}
          aria-current={!query && section === item.kind ? 'page' : undefined}
          onClick={() => goTo({ kind: item.kind })}
        >
          <item.icon size={15} />
          <span>{item.label}</span>
        </button>
      ))}
    </>
  );
}

function newPlaylist(): void {
  const playlist = createPlaylist();
  goTo({ kind: 'playlist', id: playlist.id });
  setRenaming(playlist.id);
}

export function Sidebar({ folder }: { folder: string }) {
  const windowControls = useWindow();
  const playlists = useMusicStore((s) => s.playlists);
  const view = useNavStore((s) => s.view);
  const query = useNavStore((s) => s.query);

  return (
    <nav className={styles.sidebar} aria-label="Music">
      <div
        className={styles.handle}
        onPointerDown={(event) => windowControls.startDrag(event)}
        onDoubleClick={() => windowControls.toggleMaximize()}
      />
      <div className={styles.scroll}>
        <h2>Listen</h2>
        <SectionLinks group="listen" />
        <h2>Library</h2>
        <SectionLinks group="library" />
        <h2>
          Playlists
          <button
            type="button"
            aria-label="New Playlist"
            title="New Playlist"
            onClick={newPlaylist}
          >
            <Plus size={14} />
          </button>
        </h2>
        {playlists.map((playlist) => (
          <button
            key={playlist.id}
            type="button"
            className={styles.link}
            aria-current={
              !query && view.kind === 'playlist' && view.id === playlist.id ? 'page' : undefined
            }
            onClick={() => goTo({ kind: 'playlist', id: playlist.id })}
            onContextMenu={(event) =>
              openContextMenu(event, [
                {
                  label: 'Rename',
                  onSelect: () => {
                    goTo({ kind: 'playlist', id: playlist.id });
                    setRenaming(playlist.id);
                  },
                },
                {
                  label: 'Delete',
                  danger: true,
                  onSelect: () => {
                    deletePlaylist(playlist.id);
                    if (view.kind === 'playlist' && view.id === playlist.id) {
                      goTo({ kind: 'songs' });
                    }
                  },
                },
              ])
            }
          >
            <ListMusic size={15} />
            <span>{playlist.name}</span>
          </button>
        ))}
        {!playlists.length && <p className={styles.hint}>Press + to make one.</p>}
      </div>
      <div className={styles.foot}>
        <AddMusicButton folder={folder} tone="quiet" />
      </div>
    </nav>
  );
}

/** The sidebar's places as a row of pills, for windows too narrow for it. */
export function PillNav() {
  const view = useNavStore((s) => s.view);
  const query = useNavStore((s) => s.query);
  const playlists = useMusicStore((s) => s.playlists);
  const section = sectionOf(view);
  return (
    <nav className={styles.pills} aria-label="Music">
      {SECTIONS.map((item) => (
        <button
          key={item.kind}
          type="button"
          aria-current={!query && section === item.kind ? 'page' : undefined}
          onClick={() => goTo({ kind: item.kind })}
        >
          {item.label}
        </button>
      ))}
      {playlists.map((playlist) => (
        <button
          key={playlist.id}
          type="button"
          aria-current={
            !query && view.kind === 'playlist' && view.id === playlist.id ? 'page' : undefined
          }
          onClick={() => goTo({ kind: 'playlist', id: playlist.id })}
        >
          {playlist.name}
        </button>
      ))}
      <button type="button" aria-label="New Playlist" title="New Playlist" onClick={newPlaylist}>
        <Plus size={13} />
      </button>
    </nav>
  );
}
