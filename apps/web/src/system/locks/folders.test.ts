import { describe, expect, it } from 'vitest';

import {
  holdsLocked,
  isLockedRoot,
  lockedFolders,
  lockedRootOf,
  lockScript,
  unlockScript,
} from './folders';

const home = '/home/ana';
const caissa = `${home}/Documents/CaissaChess`;

describe('protected folders', () => {
  it('covers projects and documents, spelled as they are on disk', () => {
    const folders = lockedFolders(home);
    expect(folders).toContain(`${home}/Development Tools/React/Caissa-3D-World`);
    expect(folders).toContain(`${home}/Development Tools/Python/akshi-the-robot`);
    expect(folders).toContain(`${home}/Documents/For University`);
    expect(folders).toContain(`${home}/Documents/IEEE Society`);
    expect(new Set(folders).size).toBe(folders.length);
  });

  it('knows a protected folder and what is inside it', () => {
    expect(lockedRootOf(caissa, home)).toBe(caissa);
    expect(lockedRootOf(`${caissa}/a/b.pdf`, home)).toBe(caissa);
    expect(lockedRootOf(`${caissa}/../Knowledge`, home)).toBeNull();
  });

  it('does not mistake a folder whose name only starts the same', () => {
    expect(lockedRootOf(`${caissa}-copy`, home)).toBeNull();
    expect(lockedRootOf(`${home}/Development Tools/React/Caissa-notes`, home)).toBeNull();
    expect(lockedRootOf(`${home}/Development Tools/React/Caissa/src`, home)).toBe(
      `${home}/Development Tools/React/Caissa`,
    );
  });

  it('tells the folder itself from the folders around it', () => {
    expect(isLockedRoot(caissa, home)).toBe(true);
    expect(isLockedRoot(`${caissa}/a`, home)).toBe(false);
    expect(holdsLocked(`${home}/Documents`, home)).toBe(true);
    expect(holdsLocked(home, home)).toBe(true);
    expect(holdsLocked('/', home)).toBe(true);
    expect(holdsLocked(caissa, home)).toBe(false);
    expect(holdsLocked(`${home}/Music`, home)).toBe(false);
  });
});

describe('guest commands', () => {
  it('quotes paths, even ones with spaces and apostrophes', () => {
    expect(lockScript(["/a b/it's"])).toContain(`'/a b/it'\\''s'`);
    expect(unlockScript('/a b', 1000, 1000)).toBe(`chown 1000:1000 '/a b' && chmod 755 '/a b'`);
  });

  it('skips links and missing folders and never fails', () => {
    const script = lockScript(['/x']);
    expect(script).toContain('[ ! -L "$d" ]');
    expect(script).toContain('chmod 700');
    expect(script.endsWith('exit 0')).toBe(true);
    expect(lockScript([])).toBe('exit 0');
  });
});
