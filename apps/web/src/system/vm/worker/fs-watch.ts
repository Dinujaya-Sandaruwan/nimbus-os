/**
 * Reports changes to the guest filesystem, whether they come from Linux
 * (over 9p) or from the desktop. v86 has no change notifications, so the
 * mutating methods of its filesystem object are wrapped.
 */
import type { V86FileSystem } from './v86-internals';

export interface FsChanges {
  /** Folders whose entries changed. */
  dirs: string[];
  /** Inodes whose contents changed. */
  files: number[];
}

type Method = (...args: never[]) => unknown;

export function watchFilesystem(fs: V86FileSystem, onChange: (changes: FsChanges) => void): void {
  const dirs = new Set<number>();
  const files = new Set<number>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    const paths: string[] = [];
    for (const id of dirs) {
      try {
        paths.push(`/${fs.GetFullPath(id)}`.replace(/^\/+/, '/'));
      } catch {
        // The folder was deleted in the meantime.
      }
    }
    const changes = { dirs: paths, files: [...files] };
    dirs.clear();
    files.clear();
    if (changes.dirs.length || changes.files.length) onChange(changes);
  };

  const schedule = () => {
    timer ??= setTimeout(flush, 80);
  };

  const wrap = <K extends keyof V86FileSystem>(
    name: K,
    touched: (args: Parameters<Extract<V86FileSystem[K], Method>>) => void,
  ) => {
    const original = fs[name] as unknown as (...args: unknown[]) => unknown;
    (fs as unknown as Record<string, unknown>)[name] = function (
      this: V86FileSystem,
      ...args: unknown[]
    ) {
      const result = original.apply(this, args);
      touched(args as Parameters<Extract<V86FileSystem[K], Method>>);
      schedule();
      return result;
    };
  };

  wrap('CreateFile', ([, parent]) => dirs.add(parent));
  wrap('CreateDirectory', ([, parent]) => dirs.add(parent));
  wrap('CreateSymlink', ([, parent]) => dirs.add(parent));
  wrap('Link', ([parent]) => dirs.add(parent));
  wrap('Unlink', ([parent]) => dirs.add(parent));
  wrap('Rename', ([oldDir, , newDir]) => {
    dirs.add(oldDir);
    dirs.add(newDir);
  });
  wrap('Write', ([id]) => files.add(id));
  wrap('ChangeSize', ([id]) => files.add(id));
}
