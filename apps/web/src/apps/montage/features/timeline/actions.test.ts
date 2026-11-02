import { describe, expect, it } from 'vitest';

import { putSequence } from '../../shared/edit/sequence';
import { fixture, INFO, layout } from '../../shared/edit/testing';
import { createMediaItem } from '../../shared/model/create';
import { getSequence } from '../../shared/model/lookup';
import type { Sequence } from '../../shared/model/types';
import { createMontageStore, sequenceView } from '../../shared/store/store';
import { liftOrExtract, markIn, markOut, setPlayhead } from '../../shared/commands/sequence';
import {
  addEdit,
  closeGapAt,
  copy,
  paste,
  replacementFor,
  replaceSelected,
  rippleDeleteSelected,
  selectClips,
} from './actions';

/** A store with `sequence` open in the Timeline. */
function open(build: (f: ReturnType<typeof fixture>) => Sequence) {
  const f = fixture();
  const sequence = build(f);
  const store = createMontageStore(putSequence(f.project, sequence), null, 'Test');
  store.getState().openSequence(sequence.id);
  const current = () => getSequence(store.getState().project, sequence.id)!;
  return { store, current, ...f };
}

describe('timeline commands', () => {
  it('cuts the targeted tracks at the playhead as one undoable step', () => {
    const { store, current } = open(({ clip, build }) => build([[clip('a', 0, 60)]]));
    setPlayhead(store, 20);
    addEdit(store, false);
    expect(layout(current())[0]).toEqual(['a 0+20', 'a 20+40']);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Add Edit');
    store.getState().undo();
    expect(layout(current())[0]).toEqual(['a 0+60']);
  });

  it('extracts the marked part and parks the playhead at the cut', () => {
    const { store, current } = open(({ clip, build }) => build([[clip('a', 0, 60)]]));
    setPlayhead(store, 10);
    markIn(store);
    setPlayhead(store, 19);
    markOut(store);
    liftOrExtract(store, 'extract');
    expect(layout(current())[0]).toEqual(['a 0+10', 'a 10+40']);
    expect(current().inPoint).toBeNull();
    expect(sequenceView(store.getState(), current().id).playhead).toBe(10);
  });

  it('ripple deletes the selection with its linked audio', () => {
    const { store, current } = open(({ clip, build }) =>
      build(
        [[clip('a', 0, 30, { linkId: 'l' }), clip('b', 30, 30)]],
        [[clip('a', 0, 30, { kind: 'audio', linkId: 'l' })]],
      ),
    );
    const first = current().videoTracks[0]!.clips[0]!;
    selectClips(store, [first.id]);
    expect(store.getState().selectedClips).toHaveLength(2);
    rippleDeleteSelected(store);
    expect(layout(current())[0]).toEqual(['b 0+30']);
    expect(layout(current())[2]).toEqual([]);
  });

  it('says why Ripple Delete left a gap when a sync-locked track holds it', () => {
    const { store, current } = open(({ clip, build }) =>
      build([[clip('a', 0, 30), clip('b', 30, 30), clip('c', 60, 30)], [clip('title', 10, 70)]]),
    );
    selectClips(store, [current().videoTracks[0]!.clips[1]!.id]);
    rippleDeleteSelected(store);
    expect(layout(current())[0]).toEqual(['a 0+30', 'c 60+30']);
    expect(store.getState().notice?.text).toContain('Sync Lock');
    expect(store.getState().selectedClips).toEqual([]);
    closeGapAt(store, current().videoTracks[0]!.id, 40);
    expect(store.getState().notice?.text).toContain('Sync Lock');
  });

  it('stays quiet when Ripple Delete closes the gap', () => {
    const { store, current } = open(({ clip, build }) =>
      build([[clip('a', 0, 30), clip('b', 30, 30)]]),
    );
    selectClips(store, [current().videoTracks[0]!.clips[0]!.id]);
    rippleDeleteSelected(store);
    expect(layout(current())[0]).toEqual(['b 0+30']);
    expect(store.getState().notice).toBeNull();
  });

  it('pastes copies at the playhead and moves past them', () => {
    const { store, current } = open(({ clip, build }) => build([[clip('a', 0, 30)]]));
    selectClips(store, [current().videoTracks[0]!.clips[0]!.id]);
    copy(store);
    setPlayhead(store, 40);
    paste(store, 'overwrite');
    expect(layout(current())[0]).toEqual(['a 0+30', 'a 40+30']);
    expect(sequenceView(store.getState(), current().id).playhead).toBe(70);
  });

  it('replaces the selected clips with the Source monitor item from its In point', () => {
    const { store, current } = open(({ clip, build }) => build([[clip('a', 30, 30)]]));
    const other = { ...createMediaItem('/home/user/Videos/b.mp4', INFO), inPoint: 2 };
    const state = store.getState();
    state.commit('Import', {
      ...state.project,
      items: { ...state.project.items, [other.id]: other },
    });
    state.set({ source: { itemId: other.id, time: 5 } });
    const a = current().videoTracks[0]!.clips[0]!;
    expect(replacementFor(store, 'source')).toBeNull();
    selectClips(store, [a.id]);
    replaceSelected(store, 'source');
    const replaced = current().videoTracks[0]!.clips[0]!;
    expect([replaced.name, replaced.start, replaced.duration, replaced.sourceIn]).toEqual([
      'b.mp4',
      30,
      30,
      2,
    ]);
    expect(store.getState().history.entries.at(-1)?.label).toBe('Replace With Clip');
    // Match Frame puts the Source monitor's 5 seconds at the playhead, 15 frames in.
    setPlayhead(store, 45);
    replaceSelected(store, 'match');
    expect(current().videoTracks[0]!.clips[0]!.sourceIn).toBeCloseTo(4.5);
  });
});
