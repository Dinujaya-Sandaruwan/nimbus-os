import { useEffect } from 'react';

interface Options {
  video: HTMLVideoElement | null;
  title: string;
  poster: string | null;
  onNext?: (() => void) | undefined;
  onPrevious?: (() => void) | undefined;
}

/** Names the film to the computer, so its media keys and Now Playing control this player. */
export function useMediaSession({ video, title, poster, onNext, onPrevious }: Options) {
  useEffect(() => {
    if (!video || !('mediaSession' in navigator)) return undefined;
    const session = navigator.mediaSession;
    session.metadata = new MediaMetadata({
      title,
      artwork: poster ? [{ src: poster, sizes: '600x900', type: 'image/jpeg' }] : [],
    });
    const seekBy = (by: number) => {
      video.currentTime = Math.max(0, video.currentTime + by);
    };
    const actions: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ['play', () => void video.play()],
      ['pause', () => video.pause()],
      ['seekbackward', (details) => seekBy(-(details.seekOffset ?? 10))],
      ['seekforward', (details) => seekBy(details.seekOffset ?? 10)],
      [
        'seekto',
        (details) => {
          if (details.seekTime !== undefined) video.currentTime = details.seekTime;
        },
      ],
      ['nexttrack', onNext ?? null],
      ['previoustrack', onPrevious ?? null],
    ];
    for (const [action, handler] of actions) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // This browser doesn't know that action.
      }
    }
    return () => {
      session.metadata = null;
      for (const [action] of actions) {
        try {
          session.setActionHandler(action, null);
        } catch {
          // As above.
        }
      }
    };
  }, [video, title, poster, onNext, onPrevious]);
}
