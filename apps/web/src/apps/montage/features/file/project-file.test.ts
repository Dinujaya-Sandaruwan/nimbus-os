import { describe, expect, it } from 'vitest';

import { createProject, createSequence } from '../../shared/model/create';
import { createMontageStore } from '../../shared/store/store';
import { isProjectFile, projectFile, projectName } from './project-file';

describe('project files', () => {
  it('names a project after its file', () => {
    expect(projectName('/home/u/Videos/Holiday Cut.montage')).toBe('Holiday Cut');
    expect(projectName('/home/u/Videos/Cut.MONTAGE')).toBe('Cut');
    expect(projectName('/home/u/.montage')).toBe('Untitled');
    expect(isProjectFile('Cut.Montage')).toBe(true);
    expect(isProjectFile('Cut.mp4')).toBe(false);
  });

  it('saves the open Timelines and where each was left', () => {
    const a = { ...createSequence('A'), id: 'a' };
    const b = { ...createSequence('B'), id: 'b' };
    const project = { ...createProject(), items: { a, b } };
    const store = createMontageStore(project, null, 'Untitled');
    store.getState().openSequence('a');
    store.getState().updateView('a', { playhead: 90, zoom: 5, scroll: 40, targets: ['x'] });
    store.getState().updateView('b', { playhead: 10 });
    expect(projectFile(store.getState())).toEqual({
      project,
      session: {
        openSequences: ['a'],
        activeSequenceId: 'a',
        views: { a: { playhead: 90, zoom: 5, scroll: 40 } },
      },
    });
  });
});
