import { describe, expect, it } from 'vitest';

import { putSequence } from '../edit/sequence';
import { fixture } from '../edit/testing';
import { getSequence } from '../model/lookup';
import { createMontageStore } from '../store/store';
import {
  ADD_CAPTION,
  addCaptionAtPlayhead,
  CLEAR,
  clearSelectedCaptions,
  NEW_CAPTION_TRACK,
  newCaptionTrack,
} from './captions';

function setup() {
  const { project, build } = fixture({ video: 1, audio: 1 });
  const sequence = build([[]]);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  store.getState().updateView(sequence.id, { playhead: 30 });
  const now = () => getSequence(store.getState().project, sequence.id)!;
  const history = () =>
    store
      .getState()
      .history.entries.map((e) => e.label)
      .slice(1);
  return { store, now, history };
}

describe('caption commands', () => {
  it('adds a caption at the playhead, making a track if there is none', () => {
    const { store, now, history } = setup();
    const id = addCaptionAtPlayhead(store);
    const [track] = now().captionTracks;
    expect(track?.captions.map((c) => [c.id, c.start, c.duration])).toEqual([[id, 30, 90]]);
    expect(store.getState().selectedCaptions).toEqual([id]);
    expect(history()).toEqual([ADD_CAPTION]);
  });

  it('adds to the shown track', () => {
    const { store, now } = setup();
    const first = newCaptionTrack(store);
    const second = newCaptionTrack(store);
    addCaptionAtPlayhead(store);
    const count = (id: string | null) =>
      now().captionTracks.find((t) => t.id === id)?.captions.length;
    expect([count(first), count(second)]).toEqual([0, 1]);
  });

  it('clears the selected captions, and a clip selection drops them', () => {
    const { store, now, history } = setup();
    newCaptionTrack(store);
    addCaptionAtPlayhead(store);
    expect(clearSelectedCaptions(store)).toBe(true);
    expect(now().captionTracks[0]?.captions).toEqual([]);
    expect(clearSelectedCaptions(store)).toBe(false);
    expect(history()).toEqual([NEW_CAPTION_TRACK, ADD_CAPTION, CLEAR]);
    addCaptionAtPlayhead(store);
    store.getState().set({ selectedClips: [] });
    expect(store.getState().selectedCaptions).toEqual([]);
  });
});
