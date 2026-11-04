/** Puts Music together: sidebar, pages, panels, player and the bits that keep it all in step. */
import { Search, UploadCloud } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { currentTrack, stop, usePlayerStore } from '@/stores/player';
import { carriesFiles } from '@/system/fs/dnd';

import { Stage } from '../features/driving/Stage';
import { importDropped } from '../features/library/importing';
import { useLyrics } from '../features/lyrics/useLyrics';
import { NowPlaying } from '../features/now-playing/NowPlaying';
import { MiniPlayer } from '../features/transport/MiniPlayer';
import { StreamStrip } from '../features/transport/StreamStrip';
import { useCatalogue } from '../shared/catalogue';
import { smallThumbnail } from '../shared/covers/generated';
import { useWash } from '../shared/covers/wash';
import { setPanel, setQuery, useNavStore } from '../shared/nav';
import { showSourceShuffle } from '../shared/playback';
import { isStream } from '../shared/types';
import { ArtWell, SLOT_RAIL } from '../shared/ui/ArtWell';
import { Flash, NoticeBar } from '../shared/ui/NoticeBar';

import { Panels } from './Panels';
import { PillNav, Sidebar } from './Sidebar';
import { useEnrichCurrent } from './useEnrichCurrent';
import { useMusicMenus } from './useMusicMenus';
import { useOpenRequest } from './useOpenRequest';
import { useSessionPersistence } from './useSessionPersistence';
import { returnKeysAfterClick, useShortcuts } from './useShortcuts';
import { Views } from './Views';
import styles from './Shell.module.css';

/** Below this the player and panels don't get a column of their own. */
const RAIL_MIN_WIDTH = 940;

function useCompact(root: React.RefObject<HTMLElement | null>): boolean {
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => setCompact(element.clientWidth < RAIL_MIN_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [root]);
  return compact;
}

function TopBar() {
  const windowControls = useWindow();
  const query = useNavStore((s) => s.query);
  const fromHere = (event: React.SyntheticEvent) =>
    !(event.target as HTMLElement).closest('button, input');
  return (
    <div
      className={styles.topBar}
      onPointerDown={(event) => {
        if (fromHere(event)) windowControls.startDrag(event);
      }}
      onDoubleClick={(event) => {
        if (fromHere(event)) windowControls.toggleMaximize();
      }}
    >
      <label className={styles.search}>
        <Search size={13} />
        <input
          type="search"
          placeholder="Search songs, albums, artists"
          aria-label="Search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setQuery('');
              event.currentTarget.blur();
            }
          }}
        />
      </label>
    </div>
  );
}

export function Shell({ args }: { args: Record<string, unknown> | undefined }) {
  const windowControls = useWindow();
  const catalogue = useCatalogue();
  const root = useRef<HTMLDivElement>(null);
  const [dropping, setDropping] = useState(false);
  const compact = useCompact(root);
  const track = usePlayerStore((s) => currentTrack(s));
  const panel = useNavStore((s) => s.panel);
  const nowPlaying = useNavStore((s) => s.nowPlaying);
  const view = useNavStore((s) => s.view);
  const stream = isStream(track);
  const lyrics = useLyrics(track?.path);

  // A video fills only the top of its column, so what comes next starts out under it. Measured
  // here because on the first render `compact` hasn't heard the window's width yet.
  useEffect(() => {
    const wide = (root.current?.clientWidth ?? 0) >= RAIL_MIN_WIDTH;
    if (stream && wide && !useNavStore.getState().panel) setPanel('queue');
  }, [stream, compact]);

  const artwork = track?.artwork;
  const wash = useWash(
    artwork ? smallThumbnail(artwork) : undefined,
    track?.title ?? 'My Playlist',
    track?.artist ?? '',
  );

  // In this order: a file asked for at launch joins the queue that was left behind.
  useSessionPersistence(catalogue);
  useOpenRequest(args, catalogue);
  useEnrichCurrent();
  useMusicMenus(windowControls.id, catalogue.folder);
  const onKeyDown = useShortcuts(root);

  // Quitting Music stops the music, after the hook above has saved where it was.
  useEffect(() => () => stop('music'), []);

  const { setTitle, focused } = windowControls;
  useEffect(() => {
    setTitle('Music');
  }, [setTitle]);

  // So the keys work as soon as the window is in front.
  useEffect(() => {
    const element = root.current;
    if (focused && element && !element.contains(document.activeElement)) {
      element.focus({ preventScroll: true });
    }
  }, [focused]);

  // With nothing playing, the shuffle button shows the setting of the page on screen.
  useEffect(() => {
    showSourceShuffle();
  }, [view]);

  return (
    <div
      ref={root}
      className={styles.music}
      style={{ '--wash': wash } as CSSProperties}
      data-dropping={dropping || undefined}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onClick={returnKeysAfterClick}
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
        void importDropped(event.dataTransfer, catalogue.folder);
      }}
    >
      <div className={styles.body}>
        <Sidebar folder={catalogue.folder} />
        <main className={styles.main}>
          <TopBar />
          {compact && stream && <StreamStrip hasLyrics={lyrics !== null} />}
          <NoticeBar />
          <PillNav />
          {compact && panel ? (
            <div className={styles.fullPanel}>
              <Panels lyrics={lyrics} closable />
            </div>
          ) : (
            <Views className={styles.page} />
          )}
        </main>
        {!compact && (stream || panel) && (
          <aside className={styles.rail} data-stream={stream || undefined}>
            {stream && <ArtWell track={track} priority={SLOT_RAIL} className={styles.railWell} />}
            {panel && (
              <div className={styles.railPanels}>
                <Panels lyrics={lyrics} closable />
              </div>
            )}
          </aside>
        )}
      </div>
      {!(compact && stream) && <MiniPlayer hasLyrics={lyrics !== null} />}
      {nowPlaying && track && <NowPlaying panel={<Panels lyrics={lyrics} />} />}
      {dropping && (
        <div className={styles.dropOverlay}>
          <div>
            <UploadCloud size={40} strokeWidth={1.4} />
            Drop to add to My Music
          </div>
        </div>
      )}
      <Flash />
      <Stage />
    </div>
  );
}
