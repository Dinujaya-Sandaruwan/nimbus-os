import { useEffect, useMemo, useRef } from 'react';

import type { AppLaunchArgs, AppProps } from '@/apps/types';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { setVolume, skip, stop, togglePlay, usePlayerStore } from '@/stores/player';

import type { EpisodeMenuOptions } from './components/episode-menu';
import { openPodcastsFolder } from './components/links';
import { PlayerBar } from './components/PlayerBar';
import { sleepMenu, speedMenu } from './components/player-menus';
import { loadChapters } from './feeds/extras';
import { useAsync } from './hooks/use-feed';
import { checkDue, checkForEpisodes, reportProblem } from './library/check';
import { verifyDownloads } from './library/downloads';
import { cachedFeed, loadFeed } from './library/feeds';
import { OWNER, playNext, usePlayback } from './library/playback';
import { episodeKey, libraryReady, refOf, useLibrary } from './library/store';
import { useNavigation, type Navigation, type Route } from './navigation';
import styles from './Podcasts.module.css';
import { SECTIONS } from './sections';
import { Sidebar } from './Sidebar';
import { EpisodeView } from './views/EpisodeView';
import { ExploreView } from './views/ExploreView';
import { HomeView } from './views/HomeView';
import {
  DownloadsView,
  HistoryView,
  QueueView,
  SavedView,
  SubscriptionsView,
} from './views/LibraryViews';
import { SettingsView } from './views/SettingsView';
import { ShowView } from './views/ShowView';

const TABS = SECTIONS.filter((s) => ['home', 'explore', 'subscriptions', 'queue'].includes(s.id));
const CHECK_EVERY_MS = 60_000;

/** Opens what a launch asks for: a show (`feedUrl`), maybe at an episode (`episode` key). */
async function routeFor(args: AppLaunchArgs): Promise<Route | null> {
  const feedUrl = typeof args.feedUrl === 'string' ? args.feedUrl : null;
  if (!feedUrl) return null;
  const key = typeof args.episode === 'string' ? args.episode : null;
  if (key) {
    await libraryReady();
    const saved = useLibrary.getState().snapshots[key];
    if (saved) return { view: 'episode', item: saved };
    const feed = (await cachedFeed(feedUrl))?.feed ?? (await loadFeed(feedUrl).catch(() => null));
    const episode = feed?.episodes.find((e) => episodeKey(feed.url, e.id) === key);
    if (feed && episode) return { view: 'episode', item: refOf(feed, episode) };
  }
  return { view: 'show', feedUrl };
}

/** Checks for new episodes on opening and whenever the interval comes round. */
function useEpisodeChecks(): void {
  useEffect(() => {
    let live = true;
    const check = () => {
      if (live && checkDue()) void checkForEpisodes();
    };
    void libraryReady().then(() => {
      void verifyDownloads();
      check();
    });
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
}

function Page({ nav, menu }: { nav: Navigation; menu: EpisodeMenuOptions }) {
  const route = nav.route;
  switch (route.view) {
    case 'home':
      return <HomeView nav={nav} menu={menu} />;
    case 'explore':
      return <ExploreView nav={nav} query={route.query} genre={route.genre} />;
    case 'subscriptions':
      return <SubscriptionsView nav={nav} />;
    case 'queue':
      return <QueueView nav={nav} menu={menu} />;
    case 'downloads':
      return <DownloadsView nav={nav} menu={menu} />;
    case 'saved':
      return <SavedView nav={nav} menu={menu} />;
    case 'history':
      return <HistoryView nav={nav} menu={menu} />;
    case 'settings':
      return <SettingsView />;
    case 'show':
      return (
        <ShowView
          key={route.feedUrl ?? route.preview?.id}
          nav={nav}
          menu={menu}
          feedUrl={route.feedUrl}
          preview={route.preview}
        />
      );
    case 'episode':
      return <EpisodeView key={route.item.key} nav={nav} menu={menu} item={route.item} />;
  }
}

export default function PodcastsApp({ args }: AppProps) {
  const window = useWindow();
  const nav = useNavigation();
  const current = usePlayback((s) => s.current);
  const status = usePlayerStore((s) => s.status);
  const queued = useLibrary((s) => s.queue.length);
  const content = useRef<HTMLDivElement>(null);
  const chapters = useAsync(current?.episode.chapters ?? null, (signal, url) =>
    loadChapters(url, signal),
  );
  const { go, open, back } = nav;
  const menu = useMemo<EpisodeMenuOptions>(
    () => ({
      onOpenEpisode: (item) => go({ view: 'episode', item }),
      onOpenShow: (feedUrl) => go({ view: 'show', feedUrl }),
    }),
    [go],
  );

  useEffect(() => {
    window.setTitle('Podcasts');
  }, [window]);

  useEpisodeChecks();

  // Quitting Podcasts stops the episode (saving where the listener was).
  useEffect(() => () => stop(OWNER), []);

  // Each launch request (e.g. from a notification) opens its show or episode.
  const handled = useRef<AppLaunchArgs | null>(null);
  useEffect(() => {
    if (!args || handled.current === args) return;
    handled.current = args;
    routeFor(args).then(
      (route) => route && go(route),
      (error: unknown) => reportProblem('Couldn’t open the episode', error),
    );
  }, [args, go]);

  // A new page starts at the top.
  useEffect(() => {
    content.current?.scrollTo(0, 0);
  }, [nav.route]);

  const playing = status === 'playing' || status === 'loading';
  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'File',
        entries: [
          { label: 'Check for New Episodes', onSelect: () => void checkForEpisodes() },
          { label: 'Import Subscriptions…', onSelect: () => open('settings') },
          { type: 'separator' },
          {
            label: 'Show Podcasts Folder in Files',
            onSelect: openPodcastsFolder,
          },
        ],
      },
      {
        label: 'View',
        entries: [
          { label: 'Back', shortcut: '⌘[', onSelect: back },
          { type: 'separator' },
          ...SECTIONS.map((section, i) => ({
            label: section.label,
            ...(i < 9 ? { shortcut: `⌥${i + 1}` } : {}),
            onSelect: () => open(section.id),
          })),
        ],
      },
      {
        label: 'Controls',
        entries: [
          {
            label: playing ? 'Pause' : 'Play',
            shortcut: 'Space',
            disabled: !current,
            onSelect: togglePlay,
          },
          {
            label: 'Skip Back',
            shortcut: '⌥←',
            disabled: !current,
            onSelect: () => skip(-useLibrary.getState().settings.skipBack),
          },
          {
            label: 'Skip Forward',
            shortcut: '⌥→',
            disabled: !current,
            onSelect: () => skip(useLibrary.getState().settings.skipForward),
          },
          { label: 'Play Next in Up Next', disabled: !queued, onSelect: () => playNext() },
          { type: 'separator' },
          { label: 'Speed', submenu: speedMenu() },
          { label: 'Sleep Timer', submenu: sleepMenu() },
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
    // Speed and sleep menus are read afresh whenever the menus are.
    [back, open, playing, current, queued],
  );
  useAppMenus(window.id, menus);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select')) return;
    const { code, altKey, metaKey, ctrlKey } = event;
    const settings = useLibrary.getState().settings;
    if (code === 'Space' && !target.closest('button') && !altKey) togglePlay();
    else if (altKey && code === 'ArrowLeft') skip(-settings.skipBack);
    else if (altKey && code === 'ArrowRight') skip(settings.skipForward);
    else if (altKey && code === 'ArrowUp') setVolume(usePlayerStore.getState().volume + 0.1);
    else if (altKey && code === 'ArrowDown') setVolume(usePlayerStore.getState().volume - 0.1);
    else if ((metaKey || ctrlKey) && code === 'BracketLeft') back();
    else if (altKey && /^Digit[1-9]$/.test(code)) {
      const section = SECTIONS[Number(code.slice(5)) - 1];
      if (!section) return;
      open(section.id);
    } else return;
    event.preventDefault();
  };

  const fromToolbar = (event: React.SyntheticEvent) =>
    !(event.target as HTMLElement).closest('button, input, [role="slider"]');

  return (
    <div className={styles.podcasts} tabIndex={-1} onKeyDown={onKeyDown}>
      <Sidebar nav={nav} onDragStart={window.startDrag} />
      <main className={styles.main}>
        <div
          className={styles.toolbar}
          onPointerDown={(event) => {
            if (fromToolbar(event)) window.startDrag(event);
          }}
          onDoubleClick={(event) => {
            if (fromToolbar(event)) window.toggleMaximize();
          }}
        >
          <PlayerBar
            chapters={chapters.value ?? []}
            onOpen={(item) => go({ view: 'episode', item })}
          />
        </div>
        <div className={styles.narrowBar}>
          <div className={styles.tabs} role="tablist">
            {TABS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={nav.section === id}
                onClick={() => open(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.content} ref={content}>
          <Page nav={nav} menu={menu} />
        </div>
      </main>
    </div>
  );
}
