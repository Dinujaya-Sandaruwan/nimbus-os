/**
 * Playback for one Montage window: plays the Program monitor's sequence or
 * the Source monitor's item, moving the playhead a frame at a time. At
 * normal speed the audio clock leads; shuttling (J and L) runs on the
 * wall clock with the sound off. Moving the playhead or editing while
 * playing carries on from the new state.
 */
import { getSequence, getSource, sequenceDuration } from '../model/lookup';
import type { Project, Sequence } from '../model/types';
import type { MonitorId, MontageState, MontageStore } from '../store/store';
import { framesToSeconds, secondsToFrames } from '../time';
import { AudioEngine, type Levels } from './audio';
import { audioPlan } from './plan';
import { previewFrame, previewSequence, previewTime } from './preview';

/** What a monitor plays and where its playhead is. */
export interface Deck {
  sequence: Sequence;
  frame: number;
  /** Marks in frames of `sequence`. */
  inPoint: number | null;
  outPoint: number | null;
}

export function deckFor(state: MontageState, monitor: MonitorId): Deck | null {
  if (monitor === 'program') {
    const sequence = getSequence(state.project, state.activeSequenceId);
    if (!sequence) return null;
    const frame = state.views[sequence.id]?.playhead ?? 0;
    return { sequence, frame, inPoint: sequence.inPoint, outPoint: sequence.outPoint };
  }
  const item = getSource(state.project, state.source.itemId);
  if (!item) return null;
  const sequence = previewSequence(state.project, item);
  const frame = previewFrame(item, sequence, state.source.time);
  const mark = (time: number | null) => (time === null ? null : previewFrame(item, sequence, time));
  if (item.kind === 'media')
    return { sequence, frame, inPoint: mark(item.inPoint), outPoint: mark(item.outPoint) };
  if (item.kind === 'sequence')
    return { sequence, frame, inPoint: item.inPoint, outPoint: item.outPoint };
  return { sequence, frame, inPoint: null, outPoint: null };
}

/** Moves a monitor's playhead to `frame` of its deck's sequence. */
export function setDeckFrame(store: MontageStore, monitor: MonitorId, frame: number) {
  const state = store.getState();
  const whole = Math.max(0, Math.round(frame));
  if (monitor === 'program') {
    if (state.activeSequenceId) state.updateView(state.activeSequenceId, { playhead: whole });
    return;
  }
  const item = getSource(state.project, state.source.itemId);
  if (!item) return;
  const sequence = previewSequence(state.project, item);
  state.set({ source: { itemId: item.id, time: previewTime(item, sequence, whole) } });
}

/** The next J/L shuttle speed: faster in the same direction, or ±1 on turning round. */
export function shuttleRate(current: number, direction: 1 | -1): number {
  if (Math.sign(current) !== direction) return direction;
  return direction * Math.min(8, Math.abs(current) * 2);
}

/** The frame playing stops before: the out point when looping one, else the end. */
export function playEnd(deck: Deck, loop: boolean): number {
  // Out points are exclusive, like the end of a sequence.
  if (loop && deck.outPoint !== null) return deck.outPoint;
  return Math.max(1, sequenceDuration(deck.sequence));
}

/**
 * Where the playhead rests once playing reaches `end`. The Program's may sit
 * after the last frame, as in the Timeline; the Source's stays on its item.
 */
export function parkFrame(monitor: MonitorId, end: number): number {
  return monitor === 'source' ? Math.max(0, end - 1) : end;
}

export interface PlayOptions {
  rate?: number;
  /** Start here instead of at the playhead. */
  from?: number;
  /** Stop on reaching this frame (exclusive) instead of the end. */
  to?: number;
  /** Where to go back to once stopped, as Play Around does. */
  returnTo?: number;
}

interface Session {
  monitor: MonitorId;
  rate: number;
  sequenceId: string;
  project: Project;
  /** The frame and clock time playing started from. */
  from: number;
  wall: number;
  last: number;
  end: number;
  loopFrom: number | null;
  returnTo: number | null;
  audio: boolean;
}

export class Player {
  private engine: AudioEngine | null = null;
  private session: Session | null = null;
  private frameRequest = 0;
  private readonly unsubscribe: () => void;

  constructor(private readonly store: MontageStore) {
    this.unsubscribe = store.subscribe((state) => {
      this.follow(state);
    });
  }

  get playing(): MonitorId | null {
    return this.session?.monitor ?? null;
  }

  play(monitor: MonitorId, options: PlayOptions = {}) {
    this.stop();
    const state = this.store.getState();
    const deck = deckFor(state, monitor);
    if (!deck) return;
    const rate = options.rate ?? 1;
    const loop = state.monitors[monitor].loop;
    const end = options.to ?? playEnd(deck, loop);
    const loopFrom = loop ? (deck.inPoint ?? 0) : null;
    let from = options.from ?? deck.frame;
    if (rate > 0 && from >= end - 1) from = loopFrom ?? deck.inPoint ?? 0;
    if (rate < 0 && from <= 0) return;
    if (from !== deck.frame) setDeckFrame(this.store, monitor, from);
    const audio = rate === 1;
    this.session = {
      monitor,
      rate,
      sequenceId: deck.sequence.id,
      project: state.project,
      from,
      wall: performance.now(),
      last: from,
      end,
      loopFrom,
      returnTo: options.returnTo ?? null,
      audio,
    };
    state.set({ playback: { monitor, rate } });
    if (audio) {
      this.engine ??= new AudioEngine();
      void this.engine.play(
        audioPlan(state.project, deck.sequence),
        deck.sequence,
        framesToSeconds(from, deck.sequence.rate),
      );
    }
    this.frameRequest = requestAnimationFrame(this.step);
  }

  stop() {
    const session = this.session;
    if (!session) return;
    this.session = null;
    cancelAnimationFrame(this.frameRequest);
    this.engine?.stop();
    if (session.returnTo !== null) setDeckFrame(this.store, session.monitor, session.returnTo);
    if (this.store.getState().playback) this.store.getState().set({ playback: null });
  }

  /** Space: play from the playhead, or stop. */
  toggle(monitor: MonitorId) {
    if (this.session) this.stop();
    else this.play(monitor);
  }

  /** J (-1) and L (1): play, then faster each press; K stops. */
  shuttle(monitor: MonitorId, direction: 1 | -1) {
    const current = this.session?.monitor === monitor ? this.session.rate : 0;
    this.play(monitor, { rate: shuttleRate(current, direction) });
  }

  levels(): Levels | null {
    return this.engine?.levels() ?? null;
  }

  /** Sets faders, pan, mute and solo on what's playing now. */
  mix(sequence: Sequence) {
    this.engine?.mix(sequence);
  }

  private readonly step = () => {
    const session = this.session;
    if (!session) return;
    const state = this.store.getState();
    const deck = deckFor(state, session.monitor);
    if (!deck) {
      this.stop();
      return;
    }
    const { rate: frameRate } = deck.sequence;
    const heard = session.audio ? this.engine?.now() : null;
    const seconds =
      heard ??
      framesToSeconds(session.from, frameRate) +
        ((performance.now() - session.wall) / 1000) * session.rate;
    const frame = secondsToFrames(seconds, frameRate);
    if (session.rate > 0 && frame >= session.end) {
      if (session.loopFrom !== null) {
        const { returnTo } = session;
        session.returnTo = null;
        this.play(session.monitor, {
          rate: session.rate,
          from: session.loopFrom,
          ...(returnTo === null ? {} : { returnTo }),
        });
        return;
      }
      session.last = parkFrame(session.monitor, session.end);
      setDeckFrame(this.store, session.monitor, session.last);
      this.stop();
      return;
    }
    if (session.rate < 0 && frame <= 0) {
      session.last = 0;
      setDeckFrame(this.store, session.monitor, 0);
      this.stop();
      return;
    }
    if (frame !== session.last) {
      session.last = frame;
      setDeckFrame(this.store, session.monitor, frame);
    }
    this.frameRequest = requestAnimationFrame(this.step);
  };

  /** Keeps playing sensibly when something else changes the state. */
  private follow(state: MontageState) {
    const session = this.session;
    if (!session) return;
    if (!state.playback) {
      this.stop();
      return;
    }
    const deck = deckFor(state, session.monitor);
    if (deck?.sequence.id !== session.sequenceId) {
      this.stop();
      return;
    }
    if (deck.frame !== session.last) {
      // The playhead was moved by hand: carry on from there.
      this.play(session.monitor, { rate: session.rate, from: deck.frame });
      return;
    }
    if (state.project !== session.project) {
      session.project = state.project;
      if (session.audio) {
        this.engine?.replan(audioPlan(state.project, deck.sequence));
        this.engine?.mix(deck.sequence);
      }
      if (session.monitor === 'program' && session.loopFrom === null)
        session.end = Math.max(session.end, sequenceDuration(deck.sequence));
    }
  }

  dispose() {
    this.stop();
    this.unsubscribe();
    this.engine?.dispose();
    this.engine = null;
  }
}

const players = new WeakMap<MontageStore, Player>();

/** The window's player, made on first use. */
export function playerFor(store: MontageStore): Player {
  let player = players.get(store);
  if (!player) {
    player = new Player(store);
    players.set(store, player);
  }
  return player;
}

/** Stops playing and lets go of the audio device, when a window closes. */
export function disposePlayer(store: MontageStore) {
  players.get(store)?.dispose();
  players.delete(store);
}
