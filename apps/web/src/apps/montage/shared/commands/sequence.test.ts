import { describe, expect, it } from 'vitest';

import { putSequence } from '../edit/sequence';
import { fixture } from '../edit/testing';
import { getSequence } from '../model/lookup';
import { createMontageStore } from '../store/store';
import { goToMark } from './sequence';

function setup() {
  const { project, clip, build } = fixture();
  const sequence = build([[clip('v', 0, 30)]], []);
  const store = createMontageStore(putSequence(project, sequence), null, 'Untitled');
  store.getState().openSequence(sequence.id);
  const playhead = () => store.getState().views[sequence.id]?.playhead;
  const mark = (inPoint: number | null, outPoint: number | null) => {
    const current = getSequence(store.getState().project, sequence.id)!;
    store
      .getState()
      .commit('Marks', putSequence(store.getState().project, { ...current, inPoint, outPoint }));
  };
  return { store, playhead, mark };
}

describe('Go to In and Go to Out', () => {
  it('goes to the marks when they are set, the out on its last included frame', () => {
    const { store, playhead, mark } = setup();
    mark(5, 20);
    goToMark(store, 'in');
    expect(playhead()).toBe(5);
    goToMark(store, 'out');
    expect(playhead()).toBe(19);
  });

  it('goes to the first and last frames when no mark is set, so the button always answers', () => {
    const { store, playhead } = setup();
    goToMark(store, 'out');
    expect(playhead()).toBe(29);
    goToMark(store, 'in');
    expect(playhead()).toBe(0);
  });
});
