/**
 * Voice-over recording, as Premiere's microphone button on an audio track
 * does it: a three-second countdown, then the sequence plays from the
 * playhead while the microphone records. Stopping playback (Space, or the
 * button again) ends the take, which is saved as a WAV file in
 * ~/Videos/Voice-overs, imported into the open bin and laid over the
 * track from where recording began, as one History step.
 */
import { fs } from '@/system/fs';
import { join } from '@/system/fs/paths';

import { placeClips } from '../edit/place';
import { putSequence } from '../edit/sequence';
import { lastSeconds, openMicrophone, type Microphone } from '../media/microphone';
import { probeMedia } from '../media/probe';
import { encodeWav } from '../media/wav';
import { createClip, createMediaItem } from '../model/create';
import { addItems } from '../model/items';
import { findTrack, getSequence } from '../model/lookup';
import type { Id, MediaItem, Project } from '../model/types';
import { playerFor } from '../playback/player';
import { sequenceView, type MontageStore, type Recording } from '../store/store';
import { fps } from '../time';

/** Seconds counted down before recording starts. */
export const COUNTDOWN = 3;
/** Takes shorter than this, in seconds, were a slip of the button and are dropped. */
const SHORTEST = 0.25;
/** How long the sequence may play on while recording, in seconds: past any end. */
const LONGEST = 6 * 60 * 60;

export function recordingsFolder(): string {
  return join(fs.home(), 'Videos', 'Voice-overs');
}

/** The first "Voice-over N.wav" that `taken` says is free. */
export async function takeName(taken: (name: string) => Promise<boolean>): Promise<string> {
  for (let n = 1; ; n++) {
    const name = `Voice-over ${String(n)}.wav`;
    if (!(await taken(name))) return name;
  }
}

/**
 * The project with a recorded take added as a media item and laid over
 * the audio track from `from`, replacing what was there.
 */
export function placeTake(
  project: Project,
  sequenceId: Id,
  trackId: Id,
  item: MediaItem,
  from: number,
): Project {
  const sequence = getSequence(project, sequenceId);
  const track = sequence && findTrack(sequence, trackId);
  const added = addItems(project, [item]);
  if (!sequence || track?.kind !== 'audio') return added;
  const duration = Math.max(1, Math.floor(item.info.duration * fps(sequence.rate) + 1e-6));
  const clip = createClip('audio', item, sequence, { start: from, duration });
  return putSequence(added, placeClips(sequence, [{ trackId, clip }], 'overwrite'));
}

interface Session {
  mic: Microphone | null;
  stopped: boolean;
  report: (error: unknown) => void;
}

const sessions = new WeakMap<MontageStore, Session>();

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** How loud the microphone is while recording or counting down, 0 to 1. */
export function recordingLevel(store: MontageStore): number {
  return sessions.get(store)?.mic?.peak() ?? 0;
}

function update(store: MontageStore, patch: Partial<Recording>) {
  const { recording, set } = store.getState();
  if (recording) set({ recording: { ...recording, ...patch } });
}

function end(store: MontageStore) {
  sessions.delete(store);
  store.getState().set({ recording: null });
}

/**
 * Counts down, then records onto `trackId` of the active sequence while
 * it plays. `report` hears of a missing microphone or a take that
 * couldn't be saved.
 */
export async function startVoiceOver(
  store: MontageStore,
  trackId: Id,
  report: (error: unknown) => void,
): Promise<void> {
  if (sessions.has(store)) return;
  const state = store.getState();
  const sequence = getSequence(state.project, state.activeSequenceId);
  if (!sequence) return;
  const session: Session = { mic: null, stopped: false, report };
  sessions.set(store, session);
  const player = playerFor(store);
  player.stop();
  state.set({
    recording: {
      sequenceId: sequence.id,
      trackId,
      countdown: COUNTDOWN,
      from: sequenceView(state, sequence.id).playhead,
    },
  });
  try {
    session.mic = await openMicrophone();
  } catch (error) {
    end(store);
    report(error);
    return;
  }
  const mic = session.mic;
  for (let left = COUNTDOWN; left > 0 && !session.stopped; left--) {
    update(store, { countdown: left });
    await wait(1000);
  }
  if (session.stopped) {
    await mic.stop();
    end(store);
    return;
  }
  const from = sequenceView(store.getState(), sequence.id).playhead;
  update(store, { countdown: null, from });
  mic.start();
  player.play('program', { from, to: from + Math.round(LONGEST * fps(sequence.rate)) });
  // Recording lasts as long as the sequence plays; stopVoiceOver stops it.
  while (player.playing === 'program') await wait(50);
  // The picture waits for the sequence's sound to start, so the take is
  // kept to what played: its end lines up with where playback stopped.
  const played = sequenceView(store.getState(), sequence.id).playhead - from;
  player.stop();
  const take = lastSeconds(await mic.stop(), played / fps(sequence.rate));
  end(store);
  const samples = take.channels[0]?.length ?? 0;
  if (samples / take.sampleRate < SHORTEST) return;
  try {
    const dir = recordingsFolder();
    const videos = join(fs.home(), 'Videos');
    if (!(await fs.stat(videos))) await fs.mkdir(videos);
    if (!(await fs.stat(dir))) await fs.mkdir(dir);
    const path = join(
      dir,
      await takeName(async (name) => (await fs.stat(join(dir, name))) !== null),
    );
    await fs.write(path, encodeWav(take.channels, take.sampleRate));
    const info = await probeMedia(path);
    const now = store.getState();
    const item = createMediaItem(path, info, now.currentBin);
    now.commit('Record Voice-over', placeTake(now.project, sequence.id, trackId, item, from));
  } catch (error) {
    report(error);
  }
}

/** Stops recording and keeps the take, or cancels the countdown. */
export function stopVoiceOver(store: MontageStore): void {
  const session = sessions.get(store);
  if (!session) return;
  session.stopped = true;
  playerFor(store).stop();
}
