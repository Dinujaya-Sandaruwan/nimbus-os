/** The actions offered on an episode, in its context and "more" menus. */
import type { MenuEntry } from '@/shell/menu/types';
import { togglePlay, usePlayerStore } from '@/stores/player';
import { launchApp } from '@/system/launch';
import { dirname } from '@/system/fs/paths';

import {
  cancelDownload,
  deleteDownload,
  downloadEpisode,
  useDownloads,
} from '../library/downloads';
import { isCurrent, playEpisode } from '../library/playback';
import {
  dequeue,
  enqueue,
  isSaved,
  markPlayed,
  toggleSaved,
  useLibrary,
  type EpisodeRef,
} from '../library/store';

export interface EpisodeMenuOptions {
  onOpenEpisode?: (ref: EpisodeRef) => void;
  onOpenShow?: (feedUrl: string) => void;
  /** Extra entries for the list the episode is in, e.g. "Remove from History". */
  extra?: MenuEntry[];
}

function copy(text: string): void {
  void navigator.clipboard.writeText(text).catch(() => undefined);
}

export function episodeMenu(ref: EpisodeRef, options: EpisodeMenuOptions = {}): MenuEntry[] {
  const state = useLibrary.getState();
  const { key, episode } = ref;
  const current = isCurrent(key);
  const playing = current && usePlayerStore.getState().status === 'playing';
  const queued = state.queue.includes(key);
  const download = state.downloads[key];
  const active = useDownloads.getState().active[key];
  const played = state.progress[key]?.played ?? false;
  const canPlay = Boolean(episode.audio);

  const entries: MenuEntry[] = [
    {
      label: current ? (playing ? 'Pause' : 'Resume') : 'Play',
      disabled: !canPlay,
      onSelect: () => (current ? togglePlay() : void playEpisode(ref)),
    },
    { label: 'Play from Beginning', disabled: !canPlay, onSelect: () => void playEpisode(ref, 0) },
    { type: 'separator' },
    {
      label: 'Play Next',
      disabled: !canPlay || current,
      onSelect: () => enqueue(ref, 'next'),
    },
    queued
      ? { label: 'Remove from Up Next', onSelect: () => dequeue(key) }
      : { label: 'Add to Up Next', disabled: !canPlay || current, onSelect: () => enqueue(ref) },
    { type: 'separator' },
  ];

  if (download) {
    entries.push(
      {
        label: 'Show in Files',
        onSelect: () => launchApp('files', { path: dirname(download.path) }),
      },
      { label: 'Remove Download', danger: true, onSelect: () => void deleteDownload(key) },
    );
  } else if (active && active.status !== 'failed') {
    entries.push({ label: 'Cancel Download', onSelect: () => cancelDownload(key) });
  } else {
    entries.push({
      label: active ? 'Try Download Again' : 'Download',
      disabled: !canPlay,
      onSelect: () => downloadEpisode(ref),
    });
  }

  entries.push(
    { label: isSaved(key, state) ? 'Unsave' : 'Save for Later', onSelect: () => toggleSaved(ref) },
    {
      label: played ? 'Mark as Unplayed' : 'Mark as Played',
      onSelect: () => markPlayed([key], !played),
    },
    { type: 'separator' },
  );

  if (options.onOpenEpisode) {
    const open = options.onOpenEpisode;
    entries.push({ label: 'Episode Details', onSelect: () => open(ref) });
  }
  if (options.onOpenShow) {
    const open = options.onOpenShow;
    entries.push({ label: `Go to ${ref.show.title}`, onSelect: () => open(ref.show.feedUrl) });
  }
  const share: MenuEntry[] = [];
  if (episode.link) {
    const link = episode.link;
    share.push({ label: 'Copy Episode Link', onSelect: () => copy(link) });
  }
  if (episode.audio) {
    const audio = episode.audio.url;
    share.push({ label: 'Copy Audio Link', onSelect: () => copy(audio) });
  }
  if (share.length) entries.push({ label: 'Share', submenu: share });
  if (options.extra?.length) entries.push({ type: 'separator' }, ...options.extra);
  return entries;
}
