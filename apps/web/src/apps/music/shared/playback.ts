/** How Music starts songs: its engine, each source's shuffle setting, and no double starts. */
import {
  currentTrack,
  playTracks,
  setVolume,
  toggleShuffle,
  usePlayerStore,
  type PlayOptions,
  type PlayerEngine,
  type Track,
} from '@/stores/player';

import { flash, useNavStore } from './nav';
import { clearUnplayable, setSourceShuffle, useMusicStore } from './store';
import { sourceOf, streamId, type Source } from './types';

let engine: PlayerEngine | null = null;

/** Set once by the app, as features can't reach the engines themselves. */
export function provideEngine(given: PlayerEngine): void {
  engine = given;
}

export const playOptions = (): PlayOptions => ({
  owner: 'music',
  noun: 'song',
  ...(engine ? { engine } : {}),
});

/** A source's shuffle setting. Driving Music starts out shuffled. */
export function sourceShuffle(source: Source): boolean {
  return useMusicStore.getState().shuffleBySource[source] ?? source === 'driving';
}

export function isUnplayable(track: Track): boolean {
  const id = streamId(track);
  return id !== null && useMusicStore.getState().unplayable[id] !== undefined;
}

/** A second click on something that's still starting does nothing. */
function alreadyStarting(tracks: Track[], clicked?: Track): boolean {
  const { status } = usePlayerStore.getState();
  if (status !== 'loading') return false;
  const current = currentTrack();
  if (!current) return false;
  return clicked ? current.path === clicked.path : tracks.some((t) => t.path === current.path);
}

function setShuffle(shuffle: boolean): void {
  usePlayerStore.setState({ shuffle });
}

/**
 * Plays the clicked song and carries on through the list, shuffled if the
 * song's source is set to. Asking for a song marked unplayable tries it again.
 */
export function playList(tracks: Track[], start: number): void {
  const clicked = tracks[start];
  if (!clicked || alreadyStarting(tracks, clicked)) return;
  const id = streamId(clicked);
  if (id) clearUnplayable(id);
  const list = tracks.filter((t) => t === clicked || !isUnplayable(t));
  setShuffle(sourceShuffle(sourceOf(clicked)));
  playTracks(list, list.indexOf(clicked), playOptions());
}

export function shufflePlay(tracks: Track[]): void {
  if (alreadyStarting(tracks)) return;
  const list = tracks.filter((t) => !isUnplayable(t));
  if (!list.length) {
    flash('None of these songs can be played here');
    return;
  }
  setShuffle(true);
  playTracks(list, Math.floor(Math.random() * list.length), playOptions());
}

export function playInOrder(tracks: Track[]): void {
  if (alreadyStarting(tracks)) return;
  const list = tracks.filter((t) => !isUnplayable(t));
  if (!list.length) {
    flash('None of these songs can be played here');
    return;
  }
  setShuffle(false);
  playTracks(list, 0, playOptions());
}

/** The source the shuffle button is talking about. */
function activeSource(): Source {
  const track = currentTrack();
  if (track) return sourceOf(track);
  return useNavStore.getState().view.kind === 'mine' ? 'local' : 'driving';
}

/** The shuffle button: changes the queue and remembers the choice for that source. */
export function toggleSourceShuffle(): void {
  const source = activeSource();
  toggleShuffle();
  setSourceShuffle(source, usePlayerStore.getState().shuffle);
}

/** Before a song plays, the shuffle button shows the setting of the source on screen. */
export function showSourceShuffle(): void {
  if (!currentTrack()) setShuffle(sourceShuffle(activeSource()));
}

let levelBeforeMute = 1;

/** Mutes, or goes back to the level before muting. */
export function toggleMute(): void {
  const { volume } = usePlayerStore.getState();
  if (volume > 0) {
    levelBeforeMute = volume;
    setVolume(0);
  } else {
    setVolume(levelBeforeMute || 1);
  }
}

export function changeVolume(by: number): void {
  setVolume(usePlayerStore.getState().volume + by);
}
