import { describe, expect, it, vi } from 'vitest';

const written = new Map<string, string>();
const folders: string[] = [];
const renamed: [string, string][] = [];
const LOCKED = '/home/ana/Documents/CaissaChess';

vi.mock('@/system/fs', () => ({
  fs: {
    list: (dir: string) =>
      Promise.resolve(
        [...folders, ...written.keys()]
          .filter((path) => path.slice(0, path.lastIndexOf('/')) === dir)
          .map((path) => ({ name: path.slice(path.lastIndexOf('/') + 1) })),
      ),
    home: () => '/home/ana',
    rename: (from: string, to: string) => Promise.resolve(void renamed.push([from, to])),
    mkdir: (path: string) => Promise.resolve(void folders.push(path)),
    write: (path: string, data: Uint8Array) =>
      Promise.resolve(void written.set(path, new TextDecoder().decode(data))),
  },
}));
vi.mock('@/stores/dialogs', () => ({ confirm: vi.fn() }));
vi.mock('@/stores/notifications', () => ({ notify: vi.fn() }));
vi.mock('@/system/sounds', () => ({ playSound: vi.fn() }));
const moveToTrash = vi.fn(() => Promise.resolve());
vi.mock('@/system/fs/trash', () => ({ moveToTrash }));
vi.mock('@/system/locks', () => ({
  whyProtected: (path: string) => (path === LOCKED ? 'This folder is password protected.' : null),
  isShut: (path: string) => path === LOCKED,
}));
const { importEntries, renameItem, transfer, trash } = await import('./operations');
const { notify } = await import('@/stores/notifications');

function file(name: string, text: string): FileSystemEntry {
  return {
    name,
    isFile: true,
    isDirectory: false,
    file: (resolve: (file: File) => void) => resolve(new File([text], name)),
  } as unknown as FileSystemEntry;
}

/** A folder whose reader returns its children in batches of two, like browsers do. */
function folder(name: string, children: FileSystemEntry[]): FileSystemEntry {
  return {
    name,
    isFile: false,
    isDirectory: true,
    createReader: () => {
      let next = 0;
      return {
        readEntries: (resolve: (batch: FileSystemEntry[]) => void) => {
          resolve(children.slice(next, next + 2));
          next += 2;
        },
      };
    },
  } as unknown as FileSystemEntry;
}

describe('password-protected folders', () => {
  it("stay where they are, so that they can't slip out of the lock", async () => {
    await expect(renameItem(LOCKED, 'Open')).resolves.toBeNull();
    await expect(transfer([LOCKED], '/home/ana', 'move')).resolves.toEqual([]);
    await trash([LOCKED]);
    expect(renamed).toEqual([]);
    expect(moveToTrash).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ body: 'This folder is password protected.' }),
    );
  });

  it('take nothing in while shut', async () => {
    await expect(transfer(['/home/ana/a.txt'], LOCKED, 'move')).resolves.toEqual([]);
    expect(renamed).toEqual([]);
  });

  it('leave everything else alone', async () => {
    await expect(transfer(['/home/ana/a.txt'], '/home/ana/b', 'move')).resolves.toEqual([
      '/home/ana/b/a.txt',
    ]);
    expect(renamed).toEqual([['/home/ana/a.txt', '/home/ana/b/a.txt']]);
  });
});

describe('importEntries', () => {
  it('recreates dropped folders with all their contents', async () => {
    const project = folder('project', [
      file('package.json', '{}'),
      file('README.md', '# hi'),
      folder('src', [file('index.ts', 'export {};'), folder('empty', [])]),
    ]);
    const done = await importEntries([project, file('notes.txt', 'n')], '/home/user');

    expect(done).toEqual(['/home/user/project', '/home/user/notes.txt']);
    expect(folders).toEqual([
      '/home/user/project',
      '/home/user/project/src',
      '/home/user/project/src/empty',
    ]);
    expect(Object.fromEntries(written)).toEqual({
      '/home/user/project/package.json': '{}',
      '/home/user/project/README.md': '# hi',
      '/home/user/project/src/index.ts': 'export {};',
      '/home/user/notes.txt': 'n',
    });
  });

  it('renames a dropped folder that clashes with an existing one', async () => {
    const done = await importEntries([folder('project', [])], '/home/user');
    expect(done).toEqual(['/home/user/project 2']);
  });
});
