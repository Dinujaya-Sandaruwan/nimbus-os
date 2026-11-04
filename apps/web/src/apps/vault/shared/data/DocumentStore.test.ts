import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DocumentStore } from './DocumentStore';
import { FakeIo } from './fake-io';

const ROOT = '/v';

function setup(tree: Record<string, string | Uint8Array> = { '/v/a.md': 'one\n- [ ] task\n' }) {
  const io = new FakeIo(tree);
  const seen: [string, string][] = [];
  const store = new DocumentStore(ROOT, io, { onRead: (rel, text) => seen.push([rel, text]) });
  return { io, store, seen };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DocumentStore', () => {
  it('starts out loading, never pretending the note is empty', async () => {
    const { store } = setup();
    expect(store.get('a.md').status).toBe('loading');
    await store.open('a.md');
    expect(store.get('a.md')).toMatchObject({ status: 'ready', text: 'one\n- [ ] task\n' });
  });

  it('saves a moment after typing stops, and only once', async () => {
    const { store, io, seen } = setup();
    await store.open('a.md');
    store.edit('a.md', 'tw');
    store.edit('a.md', 'two');
    expect(store.get('a.md').dirty).toBe(true);
    await vi.advanceTimersByTimeAsync(900);
    expect(io.text('/v/a.md')).toBe('two');
    expect(io.writes).toHaveLength(1);
    expect(store.get('a.md').dirty).toBe(false);
    expect(seen.at(-1)).toEqual(['a.md', 'two']);
  });

  it('does not write when the text ends up as it was', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    store.edit('a.md', 'x');
    store.edit('a.md', 'one\n- [ ] task\n');
    expect(store.get('a.md').dirty).toBe(false);
    await vi.advanceTimersByTimeAsync(900);
    expect(io.writes).toHaveLength(0);
  });

  it('keeps the file’s line ends and mark when saving', async () => {
    const { store, io } = setup({ '/v/a.md': '\uFEFFone\r\ntwo\r\n' });
    await store.open('a.md');
    expect(store.get('a.md').text).toBe('one\ntwo\n');
    store.edit('a.md', 'one\nthree\n');
    await store.save('a.md');
    expect(io.text('/v/a.md')).toBe('\uFEFFone\r\nthree\r\n');
  });

  it('toggles a box and saves straight away', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    await store.toggleTask('a.md', 1);
    expect(io.text('/v/a.md')).toBe('one\n- [x] task\n');
    expect(store.get('a.md').dirty).toBe(false);
  });

  it('sets a property and saves straight away', async () => {
    const { store, io } = setup({ '/v/a.md': '---\ndone: false\n---\nbody' });
    await store.open('a.md');
    await store.setProperty('a.md', 0, 'true');
    expect(io.text('/v/a.md')).toBe('---\ndone: true\n---\nbody');
    expect(store.get('a.md').dirty).toBe(false);
  });

  it('keeps the text and says why when a save fails, then succeeds on retry', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    io.failWrites = true;
    store.edit('a.md', 'precious');
    expect(await store.save('a.md')).toBe(false);
    expect(store.get('a.md')).toMatchObject({
      text: 'precious',
      dirty: true,
      saveError: 'Disk full',
    });
    expect(io.text('/v/a.md')).toBe('one\n- [ ] task\n');

    io.failWrites = false;
    expect(await store.save('a.md')).toBe(true);
    expect(io.text('/v/a.md')).toBe('precious');
    expect(store.get('a.md').saveError).toBeNull();
  });

  it('refuses to save over a file someone else changed', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    io.put('/v/a.md', 'theirs');
    store.edit('a.md', 'mine');
    expect(await store.save('a.md')).toBe(false);
    expect(io.text('/v/a.md')).toBe('theirs');
    expect(store.get('a.md').conflict).toEqual({ kind: 'changed', diskText: 'theirs' });
    expect(store.get('a.md').text).toBe('mine');
  });

  it('catches a change in the same second with the same size, by comparing text', async () => {
    const { store, io } = setup({ '/v/a.md': 'aaaa' });
    await store.open('a.md');
    const file = io.files.get('/v/a.md');
    if (!file) throw new Error('no file');
    file.bytes = new TextEncoder().encode('bbbb');
    store.edit('a.md', 'cccc');
    expect(await store.save('a.md')).toBe(false);
    expect(io.text('/v/a.md')).toBe('bbbb');
  });

  it('settles a clash whichever way is chosen', async () => {
    const mine = setup();
    await mine.store.open('a.md');
    mine.io.put('/v/a.md', 'theirs');
    mine.store.edit('a.md', 'mine');
    await mine.store.save('a.md');
    expect(await mine.store.resolveConflict('a.md', 'mine')).toBe(true);
    expect(mine.io.text('/v/a.md')).toBe('mine');
    expect(mine.store.get('a.md').conflict).toBeNull();

    const disk = setup();
    await disk.store.open('a.md');
    disk.io.put('/v/a.md', 'theirs');
    disk.store.edit('a.md', 'mine');
    await disk.store.save('a.md');
    await disk.store.resolveConflict('a.md', 'disk');
    expect(disk.store.get('a.md')).toMatchObject({ text: 'theirs', dirty: false, conflict: null });
    expect(disk.io.text('/v/a.md')).toBe('theirs');
  });

  it('reloads a clean note changed elsewhere, but not a dirty one', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    io.put('/v/a.md', 'theirs');
    io.notify({ dirs: [ROOT] });
    await vi.advanceTimersByTimeAsync(200);
    expect(store.get('a.md').text).toBe('theirs');

    store.edit('a.md', 'mine');
    io.put('/v/a.md', 'theirs again');
    io.notify({ dirs: [ROOT] });
    await vi.advanceTimersByTimeAsync(200);
    expect(store.get('a.md')).toMatchObject({
      text: 'mine',
      conflict: { kind: 'changed', diskText: 'theirs again' },
    });
    await vi.advanceTimersByTimeAsync(2000);
    expect(io.text('/v/a.md')).toBe('theirs again');
  });

  it('does not treat its own save as someone else’s edit', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    store.edit('a.md', 'mine');
    await store.save('a.md');
    io.notify({ dirs: [ROOT] });
    await vi.advanceTimersByTimeAsync(200);
    expect(store.get('a.md')).toMatchObject({ text: 'mine', conflict: null, dirty: false });
    expect(io.writes).toHaveLength(1);
  });

  it('asks before bringing back a note deleted elsewhere, and keeps the text meanwhile', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    io.remove('/v/a.md');
    io.notify({ dirs: [ROOT] });
    await vi.advanceTimersByTimeAsync(200);
    expect(store.get('a.md').conflict).toEqual({ kind: 'deleted' });

    store.edit('a.md', 'still typing');
    expect(await store.save('a.md')).toBe(false);
    expect(io.files.has('/v/a.md')).toBe(false);

    expect(await store.resolveConflict('a.md', 'mine')).toBe(true);
    expect(io.text('/v/a.md')).toBe('still typing');
  });

  it('never overwrites a note that is not UTF-8', async () => {
    const { store, io } = setup({ '/v/a.md': new Uint8Array([0xff, 0xfe, 0x41]) });
    await store.open('a.md');
    expect(store.get('a.md').status).toBe('undecodable');
    store.edit('a.md', 'x');
    await store.save('a.md');
    expect(io.writes).toHaveLength(0);
  });

  it('refuses a note too big for a text box', async () => {
    const { store } = setup({ '/v/a.md': new Uint8Array(6 * 1024 * 1024).fill(97) });
    await store.open('a.md');
    expect(store.get('a.md').status).toBe('toolarge');
  });

  it('reports a missing note, and can try again', async () => {
    const { store, io } = setup({});
    io.dirs.add(ROOT);
    await store.open('a.md');
    expect(store.get('a.md').status).toBe('failed');
    io.put('/v/a.md', 'here now');
    await store.retryLoad('a.md');
    expect(store.get('a.md')).toMatchObject({ status: 'ready', text: 'here now' });
  });

  it('saves what was typed during a save afterwards', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    store.edit('a.md', 'first');
    const saving = store.save('a.md');
    store.edit('a.md', 'second');
    await saving;
    expect(await store.flushAll()).toBe(true);
    expect(io.text('/v/a.md')).toBe('second');
  });

  it('reads a note once, however many ask', async () => {
    const { store, io } = setup();
    await Promise.all([store.open('a.md'), store.open('a.md')]);
    expect(io.reads).toHaveLength(1);
  });

  it('flushes everything before closing, and says if it could not', async () => {
    const { store, io } = setup({ '/v/a.md': 'a', '/v/b.md': 'b' });
    await store.open('a.md');
    await store.open('b.md');
    store.edit('a.md', 'A');
    store.edit('b.md', 'B');
    expect(store.hasUnsaved()).toBe(true);
    expect(await store.flushAll()).toBe(true);
    expect(io.text('/v/a.md')).toBe('A');
    expect(io.text('/v/b.md')).toBe('B');

    io.failWrites = true;
    store.edit('a.md', 'AA');
    expect(await store.flushAll()).toBe(false);
  });

  it('writes nothing while a note’s file moves, then saves what was typed to the new name', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    const resume = await store.holdSaves('a.md');
    store.edit('a.md', 'typed during the move');
    await vi.advanceTimersByTimeAsync(900);
    expect(io.writes).toHaveLength(0);
    expect(store.get('a.md').dirty).toBe(true);

    io.put('/v/b.md', io.text('/v/a.md') ?? '');
    io.remove('/v/a.md');
    store.rename('a.md', 'b.md');
    resume();
    await vi.advanceTimersByTimeAsync(900);
    expect(io.text('/v/b.md')).toBe('typed during the move');
    expect(io.files.has('/v/a.md')).toBe(false);
    expect(store.get('b.md').conflict).toBeNull();
  });

  it('doesn’t call a note deleted when it hears of its file moving', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    await store.holdSaves('a.md');
    io.remove('/v/a.md');
    await store.check('a.md');
    expect(store.get('a.md').conflict).toBeNull();
  });

  it('takes typing sent to the old name just after a rename', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    io.put('/v/b.md', io.text('/v/a.md') ?? '');
    io.remove('/v/a.md');
    store.rename('a.md', 'b.md');
    store.edit('a.md', 'late key');
    expect(store.get('b.md').text).toBe('late key');
    await vi.advanceTimersByTimeAsync(900);
    expect(io.text('/v/b.md')).toBe('late key');
    expect(io.files.has('/v/a.md')).toBe(false);
  });

  it('only counts a real failure as trouble, not typing that has carried on', async () => {
    const { store } = setup();
    await store.open('a.md');
    store.edit('a.md', 'still typing');
    expect(store.hasTrouble('a.md')).toBe(false);
    expect(store.hasTrouble()).toBe(false);
  });

  it('follows a rename, saving to the new name', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    store.edit('a.md', 'moved text');
    io.put('/v/b.md', io.text('/v/a.md') ?? '');
    io.remove('/v/a.md');
    store.rename('a.md', 'b.md');
    await vi.advanceTimersByTimeAsync(900);
    expect(io.text('/v/b.md')).toBe('moved text');
    expect(io.files.has('/v/a.md')).toBe(false);
  });

  it('follows a renamed folder, for the notes inside it', async () => {
    const { store, io } = setup({ '/v/dir/n.md': 'x', '/v/dirty.md': 'y' });
    await store.open('dir/n.md');
    await store.open('dirty.md');
    store.edit('dir/n.md', 'moved with its folder');
    store.edit('dirty.md', 'stays');
    io.put('/v/new/n.md', 'x');
    io.remove('/v/dir/n.md');
    store.rename('dir', 'new');
    await vi.advanceTimersByTimeAsync(900);
    expect(io.text('/v/new/n.md')).toBe('moved with its folder');
    expect(io.text('/v/dirty.md')).toBe('stays');
  });

  it('keeps a released note until its text is safely written', async () => {
    const { store, io } = setup();
    await store.open('a.md');
    store.edit('a.md', 'last words');
    store.release('a.md');
    await vi.advanceTimersByTimeAsync(10);
    expect(io.text('/v/a.md')).toBe('last words');
    expect(store.get('a.md').status).toBe('loading');
  });
});
