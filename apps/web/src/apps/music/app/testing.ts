/** A silent engine for tests, and a song to play on it. */
import type { PlayerEngine, Track } from '@/stores/player';

const nothing = (): void => undefined;

export function fakeEngine(): PlayerEngine {
  let loaded = false;
  return {
    connect: nothing,
    load: () => {
      loaded = true;
    },
    hasMedia: () => loaded,
    play: nothing,
    pause: nothing,
    replay: nothing,
    seek: nothing,
    currentTime: () => 0,
    totalTime: () => null,
    setRate: nothing,
    setVolume: nothing,
    unload: () => {
      loaded = false;
    },
  };
}

export const song = (name: string, album = 'An Album'): Track => ({
  path: `/home/me/Music/${name}.mp3`,
  title: name,
  artist: 'An Artist',
  album,
});
