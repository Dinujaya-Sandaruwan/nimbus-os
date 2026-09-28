import { describe, expect, it } from 'vitest';

import { putSequence } from '../../shared/edit/sequence';
import { fixture, layout } from '../../shared/edit/testing';
import { getSequence } from '../../shared/model/lookup';
import type { Sequence } from '../../shared/model/types';
import { createMontageStore, sequenceView } from '../../shared/store/store';
import { liftOrExtract, markIn, markOut, setPlayhead } from '../../shared/commands/sequence';
import { addEdit, copy, paste, rippleDeleteSelected, selectClips } from './actions';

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

  it('pastes copies at the playhead and moves past them', () => {
    const { store, current } = open(({ clip, build }) => build([[clip('a', 0, 30)]]));
    selectClips(store, [current().videoTracks[0]!.clips[0]!.id]);
    copy(store);
    setPlayhead(store, 40);
    paste(store, 'overwrite');
    expect(layout(current())[0]).toEqual(['a 0+30', 'a 40+30']);
    expect(sequenceView(store.getState(), current().id).playhead).toBe(70);
  });
});
