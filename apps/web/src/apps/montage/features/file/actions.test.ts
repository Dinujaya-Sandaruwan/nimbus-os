import { beforeEach, describe, expect, it, vi } from 'vitest';

const files = new Map<string, string>();
vi.mock('@/system/fs', () => ({
  fs: {
    home: () => '/home/u',
    stat: (path: string) =>
      Promise.resolve(files.has(path) ? { size: files.get(path)?.length ?? 0 } : null),
    readText: (path: string) => Promise.resolve(files.get(path) ?? ''),
    write: (path: string, text: string) => {
      files.set(path, text);
      return Promise.resolve();
    },
  },
}));
vi.mock('@/system/launch', () => ({ launchApp: vi.fn() }));

const { useDialogStore } = await import('@/stores/dialogs');
const { useFileDialogStore } = await import('@/stores/file-dialogs');
const { launchApp } = await import('@/system/launch');
const { createProject, createSequence } = await import('../../shared/model/create');
const { parseProject } = await import('../../shared/model/file');
const { createMontageStore, isDirty } = await import('../../shared/store/store');
const { confirmDiscard, openProjectAt, saveProject, saveProjectAs } = await import('./actions');
const { useRecentProjects } = await import('./recent');

/** Answers the next save or open panel with `path`. */
function answerPanel(path: string | null) {
  return vi.waitFor(() => {
    const dialog = useFileDialogStore.getState().dialog;
    if (!dialog) throw new Error('no panel yet');
    useFileDialogStore.setState({ dialog: null });
    dialog.resolve(path);
    return dialog;
  });
}

/** Answers the next alert or question with `value`. */
function answerDialog(value: unknown) {
  return vi.waitFor(() => {
    const [dialog] = useDialogStore.getState().queue;
    if (!dialog) throw new Error('no dialog yet');
    useDialogStore.setState({ queue: [] });
    dialog.resolve(value);
    return dialog;
  });
}

function edited() {
  const store = createMontageStore(createProject(), null, 'Untitled');
  const sequence = { ...createSequence('Sequence 01'), id: 's' };
  store.getState().commit('New Sequence', { ...createProject(), items: { s: sequence } });
  store.getState().openSequence('s');
  store.getState().updateView('s', { playhead: 75 });
  return store;
}

beforeEach(() => {
  files.clear();
  vi.mocked(launchApp).mockClear();
});

describe('saving and opening projects', () => {
  it('saves as a .montage file, then saves again in place', async () => {
    const store = edited();
    const saving = saveProjectAs(store, 'w');
    const panel = await answerPanel('/home/u/Videos/Holiday');
    expect(panel.defaultName).toBe('Untitled.montage');
    expect(panel.directory).toBe('/home/u/Videos');
    expect(await saving).toBe(true);
    expect([...files.keys()]).toEqual(['/home/u/Videos/Holiday.montage']);
    expect(store.getState().name).toBe('Holiday');
    expect(isDirty(store.getState())).toBe(false);

    store.getState().undo();
    expect(await saveProject(store, 'w')).toBe(true);
    expect(useFileDialogStore.getState().dialog).toBeNull();
    expect(parseProject(files.get('/home/u/Videos/Holiday.montage') ?? '').project.items).toEqual(
      {},
    );
  });

  it('opens a project in an untouched window, with its Timelines as they were', async () => {
    const saved = edited();
    const saving = saveProjectAs(saved, 'w');
    await answerPanel('/home/u/Videos/Cut.montage');
    await saving;

    const store = createMontageStore(createProject(), null, 'Untitled');
    await openProjectAt(store, 'w', '/home/u/Videos/Cut.montage');
    const state = store.getState();
    expect(state.name).toBe('Cut');
    expect(state.path).toBe('/home/u/Videos/Cut.montage');
    expect(state.project).toEqual(saved.getState().project);
    expect(state.activeSequenceId).toBe('s');
    expect(state.views.s?.playhead).toBe(75);
    expect(isDirty(state)).toBe(false);
    expect(launchApp).not.toHaveBeenCalled();

    // A window with work in it opens the project in a new one instead.
    await openProjectAt(edited(), 'w', '/home/u/Videos/Cut.montage');
    expect(launchApp).toHaveBeenCalledWith('montage', { path: '/home/u/Videos/Cut.montage' });
  });

  it('says why a file couldn’t be opened', async () => {
    files.set('/home/u/notes.montage', 'hello');
    const store = createMontageStore(createProject(), null, 'Untitled');
    const opening = openProjectAt(store, 'w', '/home/u/notes.montage');
    const alert = await answerDialog(undefined);
    await opening;
    expect(alert.title).toBe('“notes.montage” couldn’t be opened.');
    expect(alert.message).toBe('This file isn’t a Montage project.');
    expect(store.getState().path).toBeNull();
  });

  it('remembers projects opened and saved, and forgets ones that are gone', async () => {
    useRecentProjects.getState().clear();
    const saving = saveProjectAs(edited(), 'w');
    await answerPanel('/home/u/Videos/One.montage');
    await saving;
    files.set('/home/u/Videos/Two.montage', files.get('/home/u/Videos/One.montage') ?? '');
    await openProjectAt(
      createMontageStore(createProject(), null, 'Untitled'),
      'w',
      '/home/u/Videos/Two.montage',
    );
    expect(useRecentProjects.getState().paths).toEqual([
      '/home/u/Videos/Two.montage',
      '/home/u/Videos/One.montage',
    ]);
    files.delete('/home/u/Videos/One.montage');
    const opening = openProjectAt(
      createMontageStore(createProject(), null, 'Untitled'),
      'w',
      '/home/u/Videos/One.montage',
    );
    await answerDialog(undefined);
    await opening;
    expect(useRecentProjects.getState().paths).toEqual(['/home/u/Videos/Two.montage']);
  });

  it('asks before losing unsaved changes', async () => {
    expect(await confirmDiscard(createMontageStore(createProject(), null, 'Untitled'), 'w')).toBe(
      true,
    );
    const store = edited();
    const cancelled = confirmDiscard(store, 'w');
    await answerDialog('cancel');
    expect(await cancelled).toBe(false);
    const discarded = confirmDiscard(store, 'w');
    await answerDialog('discard');
    expect(await discarded).toBe(true);
    const saving = confirmDiscard(store, 'w');
    await answerDialog('save');
    await answerPanel('/home/u/Videos/Kept');
    expect(await saving).toBe(true);
    expect(files.has('/home/u/Videos/Kept.montage')).toBe(true);
  });
});
