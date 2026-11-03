/** Loads YouTube's IFrame Player API the first time a streamed song plays. */

/** Only what Music uses of the player. */
export interface YouTubePlayer {
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  cueVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
}

export interface YouTubeOptions {
  host: string;
  width: string;
  height: string;
  videoId?: string;
  playerVars: Record<string, string | number>;
  events: {
    onReady: () => void;
    onStateChange: (event: { data: number }) => void;
    onError: (event: { data: number }) => void;
  };
}

export type YouTubeConstructor = new (host: HTMLElement, options: YouTubeOptions) => YouTubePlayer;

declare global {
  interface Window {
    YT?: { Player?: YouTubeConstructor };
    onYouTubeIframeAPIReady?: () => void;
  }
}

const API_URL = 'https://www.youtube.com/iframe_api';
const LOAD_TIMEOUT = 15_000;

let loading: Promise<YouTubeConstructor> | null = null;

/** Resolves with the player class; a failed load can be tried again. */
export function loadYouTubeApi(): Promise<YouTubeConstructor> {
  const ready = window.YT?.Player;
  if (ready) return Promise.resolve(ready);
  if (loading) return loading;
  loading = new Promise<YouTubeConstructor>((resolve, reject) => {
    const script = document.createElement('script');
    const giveUp = (reason: string) => {
      clearTimeout(timer);
      script.remove();
      loading = null;
      reject(new Error(reason));
    };
    const timer = setTimeout(() => giveUp('YouTube took too long to answer.'), LOAD_TIMEOUT);
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      clearTimeout(timer);
      const Player = window.YT?.Player;
      if (Player) resolve(Player);
      else giveUp('YouTube sent a player this version can’t use.');
    };
    script.src = API_URL;
    script.async = true;
    script.onerror = () => giveUp('YouTube could not be reached.');
    document.head.appendChild(script);
  });
  return loading;
}
