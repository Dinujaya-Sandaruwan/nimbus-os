/**
 * The one streaming engine, connected to the browser and to Music: where it
 * shows the player, how it reports trouble, and which videos it can't play.
 */
import { create } from 'zustand';

import { notify } from '@/stores/notifications';

import { flashAction, setNotice } from '../../shared/nav';
import { markUnplayable } from '../../shared/store';
import { youTubeUrl } from '../../shared/types';

import { loadYouTubeApi } from './youtube-api';
import { createYouTubeEngine, type StreamNotice } from './youtube-engine';

/** Whether YouTube's player should be on show. */
export const useStreamStore = create<{ showing: boolean }>()(() => ({ showing: false }));

let host: HTMLElement | null = null;

/** The element the player lives in, set by the Stage. */
export function setStreamHost(element: HTMLElement | null): void {
  host = element;
}

function showNotice(notice: StreamNotice): void {
  if (!notice) {
    setNotice(null);
    return;
  }
  switch (notice.kind) {
    case 'offline':
      setNotice({ text: 'You’re offline. My Playlist will start when the connection is back.' });
      break;
    case 'autoplay':
      setNotice({ text: 'Your browser held the song back. Press play on the video.' });
      break;
    case 'slow':
      setNotice({
        text: 'This song is slow to start. If it doesn’t begin, press play on the video.',
      });
      break;
    case 'unreachable':
      setNotice({
        text: 'YouTube can’t be reached right now.',
        action: { label: 'Try Again', run: notice.retry },
      });
      break;
    case 'config':
      setNotice({
        text: 'YouTube wouldn’t start its player for this address. Open Pepol OS from its usual address and try again.',
      });
      break;
    case 'hidden':
      setNotice({
        text: 'Paused while Music is out of sight: YouTube’s player has to stay on show. It picks up when you come back.',
      });
      break;
  }
}

export const streamEngine = createYouTubeEngine({
  api: loadYouTubeApi,
  host: () => host,
  isOnline: () => navigator.onLine,
  onOnline: (listener) => {
    window.addEventListener('online', listener);
    return () => window.removeEventListener('online', listener);
  },
  setShowing: (showing) => useStreamStore.setState({ showing }),
  notice: showNotice,
  markUnplayable,
  refused: (track, videoId) => {
    flashAction(
      `“${track.title}” only plays on YouTube. Its owner doesn’t allow it elsewhere.`,
      'Open on YouTube',
      () => window.open(youTubeUrl(videoId), '_blank', 'noopener,noreferrer'),
    );
  },
  transientFailure: (track) => {
    notify({
      appId: 'music',
      title: 'Couldn’t play a song',
      body: `YouTube had trouble with ${track.title}. Skipping to the next one.`,
    });
  },
  origin: () => window.location.origin,
});
