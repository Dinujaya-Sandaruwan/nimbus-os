/**
 * Plays streamed songs through YouTube's official player, which stays on show
 * in the Stage for as long as it is in use. Its controls and branding stay as
 * they are, and it is never used to get sound without its picture.
 */
import type { EngineEvents, LoadRequest, PlayerEngine, Track } from '@/stores/player';

import { streamId } from '../../shared/types';

import type { YouTubeConstructor, YouTubePlayer } from './youtube-api';

const STATE = { unstarted: -1, ended: 0, playing: 1, paused: 2, buffering: 3, cued: 5 } as const;
/** How often to ask the player where it is; it has no event for that. */
const POLL_MS = 500;
/** A song that hasn't started by now is taken to be blocked by the browser's autoplay rule. */
const AUTOPLAY_WATCHDOG = 8000;

export type YouTubeFailure =
  /** The video is gone or private. */
  | 'missing'
  /** The owner doesn't allow it to be played in other sites. */
  | 'refused'
  /** The player couldn't identify this site; a problem with the setup, not the song. */
  | 'config'
  /** Something passing, worth trying again another time. */
  | 'transient';

/** What a YouTube player error code means for Music. */
export function classifyYouTubeError(code: number): YouTubeFailure {
  if (code === 100 || code === 2) return 'missing';
  if (code === 101 || code === 150) return 'refused';
  if (code === 153) return 'config';
  return 'transient';
}

export type StreamNotice =
  | { kind: 'offline' }
  | { kind: 'autoplay' }
  | { kind: 'slow' }
  | { kind: 'unreachable'; retry: () => void }
  | { kind: 'config' }
  | { kind: 'hidden' }
  | null;

export interface YouTubeEngineDeps {
  api: () => Promise<YouTubeConstructor>;
  /** The element the Stage set aside for the player. */
  host: () => HTMLElement | null;
  isOnline: () => boolean;
  onOnline: (listener: () => void) => () => void;
  /** The player should be on show, or not. */
  setShowing: (showing: boolean) => void;
  notice: (notice: StreamNotice) => void;
  markUnplayable: (videoId: string, code: number) => void;
  /** Says a video's owner won't have it played here, since the list moves on by itself. */
  refused: (track: Track, videoId: string) => void;
  /** Says a video failed for a passing reason. */
  transientFailure: (track: Track, code: number) => void;
  origin: () => string;
}

export interface YouTubeEngine extends PlayerEngine {
  /** Pauses while the window is hidden, and resumes if it did. */
  setHidden: (hidden: boolean) => void;
  /** Drops the player, when the Stage goes away. */
  dispose: () => void;
}

interface Pending {
  videoId: string;
  autoplay: boolean;
  startAt?: number | undefined;
}

export function createYouTubeEngine(deps: YouTubeEngineDeps): YouTubeEngine {
  let events: EngineEvents | null = null;
  let player: YouTubePlayer | null = null;
  let creating = false;
  let ready = false;
  let pending: Pending | null = null;
  let track: Track | null = null;
  let loaded = false;
  let volume = 100;
  let time = 0;
  let duration = 0;
  let wantPlaying = false;
  let poll: ReturnType<typeof setInterval> | null = null;
  let watchdog: ReturnType<typeof setTimeout> | null = null;
  let stopWaitingOnline: (() => void) | null = null;
  let hiddenPause = false;
  let hidden = false;
  /** A new video was just sent, and the player has yet to start on it. */
  let swapping = false;
  /** The player has said it is waiting on the network, and has not moved on since. */
  let buffering = false;

  const stopPoll = () => {
    if (poll) clearInterval(poll);
    poll = null;
  };
  const stopWatchdog = () => {
    if (watchdog) clearTimeout(watchdog);
    watchdog = null;
  };
  const sample = () => {
    if (!player || !ready) return;
    time = player.getCurrentTime();
    events?.time(time);
    const total = player.getDuration();
    if (total > 0 && total !== duration) {
      duration = total;
      events?.duration(total);
    }
  };

  const applyVolume = () => {
    if (!player || !ready) return;
    if (volume <= 0) player.mute();
    else {
      player.unMute();
      player.setVolume(volume);
    }
  };

  const onState = (state: number) => {
    // The player pauses the old video on its way to the new one, and no one asked for that pause.
    if (state === STATE.paused && swapping) return;
    if (state !== STATE.unstarted) swapping = false;
    buffering = state === STATE.buffering;
    switch (state) {
      case STATE.playing:
        stopWatchdog();
        deps.notice(null);
        sample();
        poll ??= setInterval(sample, POLL_MS);
        events?.playing();
        break;
      case STATE.paused:
        stopPoll();
        sample();
        // A hidden pause is ours, so playing resumes when the window returns.
        wantPlaying = hiddenPause;
        events?.paused();
        break;
      case STATE.buffering:
        events?.buffering();
        break;
      case STATE.ended:
        stopPoll();
        stopWatchdog();
        events?.ended();
        break;
      case STATE.cued:
        if (wantPlaying) player?.playVideo();
        else events?.paused();
        break;
      default:
        break;
    }
  };

  const onError = (code: number) => {
    stopPoll();
    stopWatchdog();
    const current = track;
    const videoId = streamId(current);
    if (!current || !videoId) return;
    const failure = classifyYouTubeError(code);
    if (failure === 'config') {
      deps.notice({ kind: 'config' });
      wantPlaying = false;
      events?.paused();
      return;
    }
    if (failure === 'transient') {
      deps.transientFailure(current, code);
    } else {
      deps.markUnplayable(videoId, code);
      if (failure === 'refused') deps.refused(current, videoId);
    }
    events?.failed(current, { quiet: true });
  };

  const send = ({ videoId, autoplay, startAt }: Pending) => {
    if (!player) return;
    const options = startAt ? { videoId, startSeconds: startAt } : { videoId };
    swapping = autoplay;
    buffering = false;
    if (autoplay) player.loadVideoById(options);
    else player.cueVideoById(options);
    applyVolume();
  };

  const watchAutoplay = () => {
    stopWatchdog();
    watchdog = setTimeout(() => {
      watchdog = null;
      // Still fetching the song is a slow network, not a blocked browser: keep waiting for it.
      if (buffering) {
        deps.notice({ kind: 'slow' });
        return;
      }
      deps.notice({ kind: 'autoplay' });
      wantPlaying = false;
      events?.paused();
    }, AUTOPLAY_WATCHDOG);
  };

  const create = async () => {
    if (creating) return;
    creating = true;
    let Player: YouTubeConstructor;
    try {
      Player = await deps.api();
    } catch {
      creating = false;
      const retry = () => {
        const again = pending;
        deps.notice(null);
        if (again) {
          events?.buffering();
          void create();
        }
      };
      deps.notice({ kind: 'unreachable', retry });
      wantPlaying = false;
      events?.paused();
      return;
    }
    const host = deps.host();
    if (!host) {
      // No Stage: Music is closing.
      creating = false;
      return;
    }
    const first = pending;
    // YouTube replaces the element it's given, so give it a child of the Stage's.
    const mount = document.createElement('div');
    host.replaceChildren(mount);
    player = new Player(mount, {
      host: 'https://www.youtube-nocookie.com',
      width: '100%',
      height: '100%',
      ...(first ? { videoId: first.videoId } : {}),
      playerVars: {
        autoplay: first?.autoplay ? 1 : 0,
        playsinline: 1,
        rel: 0,
        enablejsapi: 1,
        // Music's own bar plays, pauses and seeks; YouTube's would only sit over the picture.
        controls: 0,
        fs: 0,
        iv_load_policy: 3,
        origin: deps.origin(),
        ...(first?.startAt ? { start: Math.floor(first.startAt) } : {}),
      },
      events: {
        onReady: () => {
          ready = true;
          creating = false;
          applyVolume();
          // The first song went in with the player; only a newer one needs sending.
          if (pending && pending !== first) send(pending);
          pending = null;
        },
        onStateChange: (event) => onState(event.data),
        onError: (event) => onError(event.data),
      },
    });
  };

  const stopWaiting = () => {
    stopWaitingOnline?.();
    stopWaitingOnline = null;
  };

  const start = (request: Pending) => {
    deps.notice(null);
    stopWaiting();
    if (!deps.isOnline()) {
      // Pick up again as soon as the connection comes back.
      pending = request;
      deps.notice({ kind: 'offline' });
      wantPlaying = false;
      events?.paused();
      stopWaitingOnline = deps.onOnline(() => {
        stopWaiting();
        const again = pending;
        if (again) load(again);
      });
      return;
    }
    load(request);
  };

  const load = (request: Pending) => {
    deps.notice(null);
    wantPlaying = request.autoplay;
    loaded = true;
    deps.setShowing(!hidden);
    if (request.autoplay) watchAutoplay();
    if (player && ready) {
      send(request);
      pending = null;
    } else {
      pending = request;
      void create();
    }
  };

  return {
    connect: (next) => {
      events = next;
    },
    load: (next: Track, request: LoadRequest) => {
      const videoId = streamId(next);
      if (!videoId) return;
      stopPoll();
      stopWatchdog();
      track = next;
      time = request.startAt ?? 0;
      duration = next.duration ?? 0;
      hiddenPause = false;
      start({ videoId, autoplay: request.autoplay && !hidden, startAt: request.startAt });
      if (request.autoplay && hidden) {
        hiddenPause = true;
        wantPlaying = true;
        deps.notice({ kind: 'hidden' });
      }
    },
    hasMedia: () => loaded,
    play: () => {
      deps.notice(null);
      hiddenPause = false;
      wantPlaying = true;
      if (!deps.isOnline()) {
        deps.notice({ kind: 'offline' });
        wantPlaying = false;
        events?.paused();
        return;
      }
      if (player && ready) {
        watchAutoplay();
        player.playVideo();
      }
    },
    pause: () => {
      wantPlaying = false;
      swapping = false;
      hiddenPause = false;
      stopWatchdog();
      deps.notice(null);
      if (player && ready) player.pauseVideo();
      else events?.paused();
    },
    replay: () => {
      if (!player || !ready) return;
      player.seekTo(0, true);
      player.playVideo();
    },
    seek: (seconds) => {
      const target = Math.max(0, seconds);
      time = target;
      if (player && ready) player.seekTo(target, true);
    },
    currentTime: () => time,
    totalTime: () => (duration > 0 ? duration : null),
    // YouTube has its own speed setting in its controls; songs play at normal speed here.
    setRate: () => undefined,
    setVolume: (next) => {
      volume = Math.round(next * 100);
      applyVolume();
    },
    unload: () => {
      stopPoll();
      stopWatchdog();
      stopWaiting();
      pending = null;
      wantPlaying = false;
      hiddenPause = false;
      loaded = false;
      track = null;
      time = 0;
      duration = 0;
      deps.notice(null);
      deps.setShowing(false);
      if (player && ready) player.stopVideo();
    },
    setHidden: (next) => {
      if (next === hidden) return;
      hidden = next;
      if (!loaded) return;
      deps.setShowing(!hidden);
      if (hidden) {
        if (!wantPlaying || !player || !ready) return;
        hiddenPause = true;
        deps.notice({ kind: 'hidden' });
        player.pauseVideo();
      } else if (hiddenPause) {
        hiddenPause = false;
        deps.notice(null);
        wantPlaying = true;
        player?.playVideo();
      }
    },
    dispose: () => {
      stopPoll();
      stopWatchdog();
      stopWaiting();
      player?.destroy();
      player = null;
      ready = false;
      creating = false;
      loaded = false;
      pending = null;
      track = null;
    },
  };
}
