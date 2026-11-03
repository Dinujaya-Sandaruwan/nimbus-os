import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { IndexSnapshot } from '../types';

import { FakeIo } from './fake-io';
import { forgetRememberedVault, VaultIndex } from './VaultIndex';

const ROOT = '/home/me/Documents/My Notes';

const open: VaultIndex[] = [];

function start(io: FakeIo, root = ROOT): VaultIndex {
  const index = new VaultIndex(root, io);
  open.push(index);
  index.start();
  return index;
}

const settled = async (index: VaultIndex, status: IndexSnapshot['status'] = 'ready') => {
  await vi.waitFor(() => expect(index.getSnapshot().status).toBe(status), { timeout: 3000 });
  return index.getSnapshot();
};

function vaultIo(): FakeIo {
  const io = new FakeIo({
    [`${ROOT}/Home.md`]: '# Home\n[[Plan]] #start',
    [`${ROOT}/Projects/Plan.md`]: '[[Home]]',
    [`${ROOT}/Projects/Deep/Further/Old.md`]: 'old',
    [`${ROOT}/Attachments/pic.png`]: new Uint8Array([1, 2, 3]),
    [`${ROOT}/.obsidian/app.json`]: '{}',
    [`${ROOT}/.trash/Gone.md`]: 'gone',
  });
  io.dirs.add(ROOT);
  return io;
}

beforeEach(forgetRememberedVault);

afterEach(() => {
  for (const index of open.splice(0)) index.dispose();
});

describe('VaultIndex', () => {
  it('says when every folder has been listed, and wakes anyone waiting for that', async () => {
    const io = vaultIo();
    const index = start(io);
    expect(index.getSnapshot().listed).toBe(false);
    await index.whenListed();
    expect(index.getSnapshot().listed).toBe(true);
    expect(index.getSnapshot().files.has('Projects/Deep/Further/Old.md')).toBe(true);
  });

  it('does not leave anyone waiting on a folder that is not there', async () => {
    const index = start(new FakeIo());
    await index.whenListed();
    expect(index.getSnapshot().status).toBe('missing');
  });

  it('lists every file and reads every note, skipping hidden folders', async () => {
    const io = vaultIo();
    const snapshot = await settled(start(io));
    expect([...snapshot.files.keys()].sort()).toEqual([
      'Attachments/pic.png',
      'Home.md',
      'Projects/Deep/Further/Old.md',
      'Projects/Plan.md',
    ]);
    expect([...snapshot.folders].sort()).toEqual([
      '',
      'Attachments',
      'Projects',
      'Projects/Deep',
      'Projects/Deep/Further',
    ]);
    expect(snapshot.isVault).toBe(true);
    expect(snapshot.progress).toEqual({ read: 3, total: 3, failed: 0 });
    expect(snapshot.facts.get('Home.md')?.tags).toEqual(['start']);
    expect(io.reads.some((path) => path.includes('.trash') || path.endsWith('.png'))).toBe(false);
  });

  it('says a folder is missing rather than empty, and notices when it arrives', async () => {
    const io = new FakeIo();
    io.dirs.add('/home/me/Documents');
    const index = start(io);
    const missing = await settled(index, 'missing');
    expect(missing.files.size).toBe(0);

    io.put(`${ROOT}/Late.md`, 'hello');
    io.notify({ dirs: ['/home/me/Documents'] });
    const arrived = await settled(index);
    expect([...arrived.files.keys()]).toEqual(['Late.md']);
  });

  it('shows the tree before any note has been read', async () => {
    const io = vaultIo();
    let release: () => void = () => undefined;
    io.gate = new Promise((resolve) => (release = resolve));
    const index = start(io);
    await vi.waitFor(() => expect(index.getSnapshot().files.size).toBe(4));
    const during = index.getSnapshot();
    expect(during.status).toBe('crawling');
    expect(during.progress).toMatchObject({ read: 0, total: 3 });
    // One read at a time.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(io.reads).toHaveLength(1);
    release();
    await settled(index);
  });

  it('reads the newest note first', async () => {
    const io = vaultIo();
    io.put(`${ROOT}/Fresh.md`, 'new');
    await settled(start(io));
    expect(io.reads[0]).toBe(`${ROOT}/Fresh.md`);
  });

  it('keeps going past a note it cannot read, or one that is not text', async () => {
    const io = vaultIo();
    io.failReads.add(`${ROOT}/Home.md`);
    io.put(`${ROOT}/Latin.md`, new Uint8Array([0xff, 0xfe]));
    const snapshot = await settled(start(io));
    expect(snapshot.progress).toEqual({ read: 4, total: 4, failed: 1 });
    expect(snapshot.facts.get('Projects/Plan.md')?.links[0]?.target).toBe('Home');
  });

  it('reports a root it can stat but not list', async () => {
    const io = new FakeIo();
    io.files.set(ROOT, { id: 5, bytes: new Uint8Array(), mtime: 0 });
    const snapshot = await settled(start(io), 'error');
    expect(snapshot.error).toBeTruthy();
  });

  it('skips reading huge notes but still lists them', async () => {
    const io = vaultIo();
    io.put(`${ROOT}/Huge.md`, new Uint8Array(3 * 1024 * 1024).fill(97));
    const index = start(io);
    const snapshot = await settled(index);
    expect(snapshot.files.has('Huge.md')).toBe(true);
    expect(io.reads).not.toContain(`${ROOT}/Huge.md`);
    expect(index.textOf('Huge.md')).toBeNull();
  });

  it('picks up added, changed and removed files', async () => {
    const io = vaultIo();
    const index = start(io);
    await settled(index);

    io.put(`${ROOT}/Projects/New.md`, '[[Home]]');
    io.notify({ dirs: [`${ROOT}/Projects`] });
    await vi.waitFor(() => expect(index.getSnapshot().facts.has('Projects/New.md')).toBe(true));

    io.put(`${ROOT}/Home.md`, '#changed');
    const id = io.files.get(`${ROOT}/Home.md`)?.id ?? 0;
    io.notify({ files: [id] });
    await vi.waitFor(() =>
      expect(index.getSnapshot().facts.get('Home.md')?.tags).toEqual(['changed']),
    );

    io.remove(`${ROOT}/Projects/Plan.md`);
    io.notify({ dirs: [`${ROOT}/Projects`] });
    await vi.waitFor(() => expect(index.getSnapshot().files.has('Projects/Plan.md')).toBe(false));
    expect(index.getSnapshot().facts.has('Projects/Plan.md')).toBe(false);
  });

  it('notices a new folder with notes in it', async () => {
    const io = vaultIo();
    const index = start(io);
    await settled(index);
    io.put(`${ROOT}/Fresh/Dir/Note.md`, 'hi');
    io.notify({ dirs: [ROOT] });
    await vi.waitFor(() => expect(index.getSnapshot().facts.has('Fresh/Dir/Note.md')).toBe(true));
    expect(index.getSnapshot().folders.has('Fresh/Dir')).toBe(true);
  });

  it('ignores changes in hidden folders and outside the vault', async () => {
    const io = vaultIo();
    const index = start(io);
    const before = await settled(index);
    io.notify({ dirs: [`${ROOT}/.obsidian`, '/home/me/Elsewhere'] });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(index.getSnapshot()).toBe(before);
  });

  it('remembers what it read when the same vault is opened again', async () => {
    const io = vaultIo();
    const first = start(io);
    await settled(first);
    first.dispose();
    const count = io.reads.length;

    io.put(`${ROOT}/Home.md`, 'changed since');
    const again = start(io);
    const snapshot = await settled(again);
    expect(io.reads.slice(count)).toEqual([`${ROOT}/Home.md`]);
    expect(snapshot.progress.read).toBe(3);
    expect(snapshot.facts.get('Projects/Plan.md')?.links[0]?.target).toBe('Home');
  });

  it('takes in a saved note without reading it again', async () => {
    const io = vaultIo();
    const index = start(io);
    await settled(index);
    const count = io.reads.length;
    io.put(`${ROOT}/Home.md`, 'saved [[Plan]]');
    const entry = await io.stat(`${ROOT}/Home.md`);
    if (!entry) throw new Error('no entry');
    index.ingest('Home.md', 'saved [[Plan]]', entry);
    io.notify({ dirs: [ROOT], files: [entry.id] });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(io.reads.length).toBe(count);
    expect(index.textOf('Home.md')).toBe('saved [[Plan]]');
  });
});
