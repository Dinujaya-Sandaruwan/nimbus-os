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

  it('reopens a sequence that redo brings back when no Timeline is showing', () => {
    const store = createMontageStore(createProject(), null, 'Untitled');
    store.getState().commit('New Sequence', withSequences(['a']));
    store.getState().openSequence('a');
    store.getState().undo();
    expect(store.getState().activeSequenceId).toBeNull();
    store.getState().redo();
    expect(store.getState().activeSequenceId).toBe('a');
    expect(store.getState().openSequences).toEqual(['a']);
  });

  it('leaves the open Timeline alone when redo brings back another sequence', () => {
    const store = createMontageStore(withSequences(['a']), null, 'Untitled');
    store.getState().openSequence('a');
    store.getState().commit('New Sequence', withSequences(['a', 'b']));
    store.getState().undo();
    store.getState().redo();
    expect(store.getState().activeSequenceId).toBe('a');
    expect(store.getState().openSequences).toEqual(['a']);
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

  it('starts over on an opened project', () => {
    const store = createMontageStore(withSequences(['a']), null, 'Untitled');
    store.getState().commit('Edit', withSequences(['a', 'b']));
    store.getState().openSequence('a');
    store.getState().set({ selectedItems: ['a'], snapping: false });
    const opened = withSequences(['x', 'y']);
    store.getState().load(
      {
        project: opened,
        session: {
          openSequences: ['x', 'y'],
          activeSequenceId: 'y',
          views: { y: { playhead: 30, zoom: 4, scroll: 12 } },
        },
      },
      '/home/u/Cut.montage',
      'Cut.montage',
    );
    const state = store.getState();
    expect(state.project).toBe(opened);
    expect(isDirty(state)).toBe(false);
    expect(state.history.index).toBe(0);
    expect([state.path, state.name]).toEqual(['/home/u/Cut.montage', 'Cut.montage']);
    expect(state.openSequences).toEqual(['x', 'y']);
    expect(state.activeSequenceId).toBe('y');
    expect(sequenceView(state, 'y')).toMatchObject({ playhead: 30, zoom: 4, scroll: 12 });
    expect(state.selectedItems).toEqual([]);
    expect(state.snapping).toBe(false);
  });
});
