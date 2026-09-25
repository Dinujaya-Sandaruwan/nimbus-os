import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeFs } from './fake-fs.test-util';
import { watchFilesystem, type FsChanges } from './fs-watch';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('watchFilesystem', () => {
  it('reports created files by folder and written files by inode', async () => {
    const fs = createFakeFs();
    const changes: FsChanges[] = [];
    watchFilesystem(fs, (c) => changes.push(c));

    const dir = fs.CreateDirectory('docs', 0);
    const file = fs.CreateFile('a.txt', dir);
    await fs.Write(file, 0, 2, Uint8Array.of(1, 2));
    vi.advanceTimersByTime(100);

    expect(changes).toEqual([{ dirs: ['/', '/docs'], files: [file] }]);
  });

  it('updates the modification time when the guest writes', async () => {
    const fs = createFakeFs();
    watchFilesystem(fs, () => undefined);
    const file = fs.CreateFile('a.txt', 0);
    fs.GetInode(file).mtime = 1000;

    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    await fs.Write(file, 0, 1, Uint8Array.of(1));
    expect(fs.GetInode(file).mtime).toBe(Date.UTC(2026, 0, 1) / 1000);

    fs.GetInode(file).mtime = 1000;
    await fs.ChangeSize(file, 0);
    expect(fs.GetInode(file).mtime).toBe(Date.UTC(2026, 0, 1) / 1000);
  });
});
