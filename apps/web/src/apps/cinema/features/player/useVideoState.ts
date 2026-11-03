import { useEffect, useState } from 'react';

export interface VideoState {
  playing: boolean;
  time: number;
  duration: number;
  /** How far the picture is loaded ahead of `time`, as an end time. */
  bufferedTo: number;
  /** Waiting on the network: loading, seeking or starved. */
  waiting: boolean;
  ended: boolean;
  /** MediaError code when the browser gave up on the file. */
  errorCode: number | null;
}

const INITIAL: VideoState = {
  playing: false,
  time: 0,
  duration: 0,
  bufferedTo: 0,
  waiting: true,
  ended: false,
  errorCode: null,
};

function bufferedEnd(video: HTMLVideoElement): number {
  const { buffered, currentTime } = video;
  for (let index = 0; index < buffered.length; index++) {
    if (buffered.start(index) <= currentTime + 0.5 && currentTime <= buffered.end(index)) {
      return buffered.end(index);
    }
  }
  return currentTime;
}

/** What a <video> is doing, as React state. It changes about four times a second. */
export function useVideoState(video: HTMLVideoElement | null): VideoState {
  const [state, setState] = useState(INITIAL);

  useEffect(() => {
    if (!video) return undefined;

    const read = (patch: Partial<VideoState> = {}) => {
      setState((before) => ({
        ...before,
        playing: !video.paused && !video.ended,
        time: video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        bufferedTo: bufferedEnd(video),
        ended: video.ended,
        errorCode: video.error?.code ?? null,
        ...patch,
      }));
    };

    const handlers: [string, () => void][] = [
      ['timeupdate', () => read()],
      ['progress', () => read()],
      ['durationchange', () => read()],
      ['play', () => read()],
      ['pause', () => read()],
      ['ended', () => read({ waiting: false })],
      ['error', () => read({ waiting: false })],
      ['loadstart', () => read({ waiting: true, ended: false, errorCode: null })],
      ['seeking', () => read({ waiting: true })],
      ['waiting', () => read({ waiting: true })],
      ['stalled', () => read({ waiting: video.readyState < 3 })],
      ['seeked', () => read({ waiting: video.readyState < 3 })],
      ['playing', () => read({ waiting: false })],
      ['canplay', () => read({ waiting: false })],
      ['canplaythrough', () => read({ waiting: false })],
    ];
    for (const [name, handler] of handlers) video.addEventListener(name, handler);
    return () => {
      for (const [name, handler] of handlers) video.removeEventListener(name, handler);
    };
  }, [video]);

  return state;
}
