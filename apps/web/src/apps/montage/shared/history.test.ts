import { describe, expect, it } from 'vitest';

import {
  amend,
  canRedo,
  canUndo,
  createHistory,
  currentProject,
  jumpTo,
  record,
  redo,
  undo,
} from './history';
import { createProject } from './model/create';
import type { Project } from './model/types';

function version(n: number): Project {
  return { ...createProject(), settings: { ...createProject().settings, stillDuration: n } };
}

const still = (p: Project) => p.settings.stillDuration;

describe('history', () => {
  it('undoes and redoes steps', () => {
    let h = createHistory(version(0));
    h = record(h, 'One', version(1));
    h = record(h, 'Two', version(2));
    expect(canRedo(h)).toBe(false);
    h = undo(h);
    expect(still(currentProject(h))).toBe(1);
    expect(canRedo(h)).toBe(true);
    h = redo(h);
    expect(still(currentProject(h))).toBe(2);
    h = jumpTo(h, 0);
    expect(canUndo(h)).toBe(false);
  });

  it('drops redo steps when a new step is recorded', () => {
    let h = record(record(createHistory(version(0)), 'One', version(1)), 'Two', version(2));
    h = record(undo(h), 'Three', version(3));
    expect(h.entries.map((e) => e.label)).toEqual(['Open', 'One', 'Three']);
  });

  it('continues a step with the same label', () => {
    let h = record(createHistory(version(0)), 'Opacity', version(1));
    h = amend(h, 'Opacity', version(2));
    expect(h.entries.map((e) => e.label)).toEqual(['Open', 'Opacity']);
    expect(still(currentProject(h))).toBe(2);
    h = amend(h, 'Scale', version(3));
    expect(h.entries).toHaveLength(3);
  });

  it('forgets the oldest steps past the limit', () => {
    let h = createHistory(version(0));
    for (let i = 1; i <= 5; i++) h = record(h, `Step ${String(i)}`, version(i), 3);
    expect(h.entries.map((e) => e.label)).toEqual(['Step 3', 'Step 4', 'Step 5']);
    expect(h.index).toBe(2);
  });
});
