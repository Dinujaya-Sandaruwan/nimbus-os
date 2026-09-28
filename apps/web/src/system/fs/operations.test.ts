import { describe, expect, it, vi } from 'vitest';

const written = new Map<string, string>();
const folders: string[] = [];

vi.mock('@/system/fs', () => ({
  fs: {
    list: (dir: string) =>
      Promise.resolve(
        [...folders, ...written.keys()]
          .filter((path) => path.slice(0, path.lastIndexOf('/')) === dir)
          .map((path) => ({ name: path.slice(path.lastIndexOf('/') + 1) })),
      ),
    mkdir: (path: string) => Promise.resolve(void folders.push(path)),
    write: (path: string, data: Uint8Array) =>
      Promise.resolve(void written.set(path, new TextDecoder().decode(data))),
  },
}));
vi.mock('@/stores/dialogs', () => ({ confirm: vi.fn() }));
vi.mock('@/stores/notifications', () => ({ notify: vi.fn() }));
vi.mock('@/system/sounds', () => ({ playSound: vi.fn() }));
vi.mock('@/system/fs/trash', () => ({}));
const { importEntries } = await import('./operations');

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
