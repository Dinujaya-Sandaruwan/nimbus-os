import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const files = new Map<string, string>();
const folders = new Set(['/home/u']);
vi.mock('@/system/fs', () => ({
  fs: {
    home: () => '/home/u',
    stat: (path: string) =>
      Promise.resolve(files.has(path) || folders.has(path) ? { size: 0 } : null),
    mkdir: (path: string) => {
      folders.add(path);
      return Promise.resolve();
    },
    write: (path: string, text: string) => {
      files.set(path, text);
      return Promise.resolve();
    },
    list: (folder: string) =>
      Promise.resolve(
        [...files.keys()]
          .filter((p) => p.startsWith(`${folder}/`))
          .map((p) => ({ name: p.slice(folder.length + 1), type: 'file' })),
      ),
    remove: (path: string) => {
      files.delete(path);
      return Promise.resolve();
    },
  },
}));

const { createProject, createSequence } = await import('../../shared/model/create');
const { parseProject } = await import('../../shared/model/file');
const { usePreferences } = await import('../../shared/preferences');
const { createMontageStore, isDirty } = await import('../../shared/store/store');
const { autosave, autosaveName, startAutosave } = await import('./autosave');

const FOLDER = '/home/u/Videos/Montage Auto-Save';

function dirtyStore(name = 'My Cut') {
  const store = createMontageStore(createProject(), null, name);
  const sequence = createSequence('Sequence 01');
  const { project } = store.getState();
  store.getState().commit('Add', { ...project, items: { [sequence.id]: sequence } });
  return store;
}

beforeEach(() => {
  files.clear();
  folders.clear();
  folders.add('/home/u');
});

describe('auto save', () => {
  it('names copies after the project and when, so they sort by age', () => {
    expect(autosaveName('A/B: Cut', new Date(2026, 8, 3, 7, 5, 9))).toBe(
      'A-B- Cut--2026-09-03_07-05-09.montage',
    );
  });

  it('writes a copy, keeps the newest versions, and leaves the project unsaved', async () => {
    const store = dirtyStore();
    files.set(`${FOLDER}/Other--2026-01-01_00-00-00.montage`, '');
    for (let second = 0; second < 4; second++)
      await autosave(store.getState(), 2, new Date(2026, 8, 29, 12, 0, second));
    expect([...files.keys()].sort()).toEqual([
      `${FOLDER}/My Cut--2026-09-29_12-00-02.montage`,
      `${FOLDER}/My Cut--2026-09-29_12-00-03.montage`,
      `${FOLDER}/Other--2026-01-01_00-00-00.montage`,
    ]);
    const saved = parseProject(files.get(`${FOLDER}/My Cut--2026-09-29_12-00-03.montage`) ?? '');
    expect(saved.project).toEqual(store.getState().project);
    expect(isDirty(store.getState())).toBe(true);
  });

  describe('on a timer', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('saves only when there are changes it hasn’t saved yet', async () => {
      usePreferences.getState().update({ autosaveVersions: 10 });
      const clean = createMontageStore(createProject(), null, 'Clean');
      const store = dirtyStore();
      const stops = [startAutosave(clean, 5), startAutosave(store, 5)];
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      expect(files.size).toBe(1);
      expect(store.getState().status).toBe('Auto-saved My Cut.');
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      expect(files.size).toBe(1);
      store.getState().commit('Remove', { ...store.getState().project, items: {} });
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      expect(files.size).toBe(2);
      for (const stop of stops) stop();
      store.getState().commit('Settings', { ...store.getState().project, version: 1 });
      await vi.advanceTimersByTimeAsync(5 * 60_000);
      expect(files.size).toBe(2);
    });
  });
});
