import { describe, expect, it } from 'vitest';

import { createProject, createSequence } from '../model/create';
import type { Project } from '../model/types';
import { createMontageStore, isDirty, sequenceView } from './store';

function withSequences(names: string[]): Project {
  const project = createProject();
  const items = Object.fromEntries(
    names.map((name) => [name, { ...createSequence(name), id: name }]),
  );
  return { ...project, items };
}

describe('Montage store', () => {
  it('records edits and undoes them', () => {
    const store = createMontageStore(createProject(), null, 'Untitled');
    expect(isDirty(store.getState())).toBe(false);
    const next = withSequences(['a']);
    store.getState().commit('New Sequence', next);
    expect(store.getState().project).toBe(next);
    expect(isDirty(store.getState())).toBe(true);
    store.getState().undo();
    expect(store.getState().project.items).toEqual({});
    store.getState().redo();
    expect(store.getState().project).toBe(next);
  });

  it('opens and closes sequence tabs', () => {
    const store = createMontageStore(withSequences(['a', 'b', 'c']), null, 'Untitled');
    const { openSequence, closeSequence } = store.getState();
    openSequence('a');
    openSequence('b');
    openSequence('c');
    openSequence('b');
    expect(store.getState().openSequences).toEqual(['a', 'b', 'c']);
    expect(store.getState().activeSequenceId).toBe('b');
    closeSequence('b');
    expect(store.getState().activeSequenceId).toBe('c');
    closeSequence('c');
    expect(store.getState().activeSequenceId).toBe('a');
  });

  it('forgets sequences that an undo removes', () => {
    const store = createMontageStore(withSequences(['a']), null, 'Untitled');
    store.getState().commit('New Sequence', withSequences(['a', 'b']));
    store.getState().openSequence('b');
    store.getState().set({ selectedItems: ['b'] });
    store.getState().undo();
    expect(store.getState().openSequences).toEqual([]);
    expect(store.getState().activeSequenceId).toBeNull();
    expect(store.getState().selectedItems).toEqual([]);
  });

  it('keeps a view per sequence', () => {
    const store = createMontageStore(withSequences(['a']), null, 'Untitled');
    store.getState().updateView('a', { playhead: 42 });
    expect(sequenceView(store.getState(), 'a')).toMatchObject({ playhead: 42, zoom: 2 });
    expect(sequenceView(store.getState(), 'b').playhead).toBe(0);
  });
});
