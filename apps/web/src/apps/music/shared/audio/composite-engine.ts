/**
 * One engine to the player, two underneath: local files go through the Web
 * Audio decks and streamed songs through YouTube's player. Only the engine
 * holding the current song may report back. Local decks never get to run into a
 * streamed song, because that handover can't be crossfaded.
 */
import type { EngineEvents, PlayerEngine } from '@/stores/player';

import { isStream } from '../types';

export function createCompositeEngine(local: PlayerEngine, stream: PlayerEngine): PlayerEngine {
  let events: EngineEvents | null = null;
  let active: PlayerEngine = local;

  const reporter = (engine: PlayerEngine): EngineEvents => {
    const whenActive =
      <A extends unknown[]>(call: (given: EngineEvents, ...args: A) => void) =>
      (...args: A) => {
        if (events && active === engine) call(events, ...args);
      };
    return {
      time: whenActive((given, seconds: number) => given.time(seconds)),
      duration: whenActive((given, seconds: number) => given.duration(seconds)),
      playing: whenActive((given) => given.playing()),
      paused: whenActive((given) => given.paused()),
      buffering: whenActive((given) => given.buffering()),
      ended: whenActive((given) => given.ended()),
      failed: (track, options) => {
        if (events && active === engine) events.failed(track, options);
      },
      peekNext: () => {
        const following = events?.peekNext() ?? null;
        return following && !isStream(following) ? following : null;
      },
      nearEnd: () => {
        const following = events?.peekNext() ?? null;
        if (!following || isStream(following)) return false;
        return events?.nearEnd() ?? false;
      },
    };
  };

  return {
    connect: (next) => {
      events = next;
      local.connect(reporter(local));
      stream.connect(reporter(stream));
    },
    load: (track, request) => {
      const target = isStream(track) ? stream : local;
      if (target !== active) {
        active.unload();
        active = target;
      }
      target.load(track, request);
    },
    hasMedia: () => active.hasMedia(),
    play: () => active.play(),
    pause: () => active.pause(),
    replay: () => active.replay(),
    seek: (seconds) => active.seek(seconds),
    currentTime: () => active.currentTime(),
    totalTime: () => active.totalTime(),
    setRate: (rate) => active.setRate(rate),
    setVolume: (volume) => {
      local.setVolume(volume);
      stream.setVolume(volume);
    },
    unload: () => active.unload(),
  };
}
