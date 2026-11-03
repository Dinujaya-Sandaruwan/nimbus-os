import { describe, expect, it, vi } from 'vitest';

import { renameProblem } from './ops';

const taken = new Set(['/v/Dir/Taken.md', '/v/Other']);
vi.mock('@/system/fs', () => ({
  fs: { stat: (path: string) => Promise.resolve(taken.has(path) ? { path } : null) },
}));
vi.mock('@/system/fs/operations', () => ({ reportError: vi.fn(), trash: vi.fn() }));

describe('renameProblem', () => {
  it('objects to characters a name can’t have', async () => {
    expect(await renameProblem('/v', 'a.md', 'b/c', false)).toMatch(/can’t contain/);
    expect(await renameProblem('/v', 'a.md', 'b:c', false)).toMatch(/can’t contain/);
  });

  it('objects to a name already there, saying it as it was typed', async () => {
    expect(await renameProblem('/v', 'Dir/a.md', 'Taken', false)).toBe(
      '“Taken” already exists here.',
    );
    expect(await renameProblem('/v', 'Dir', 'Other', true)).toBe('“Other” already exists here.');
  });

  it('is happy with a free name, an empty one and the name it already has', async () => {
    expect(await renameProblem('/v', 'Dir/a.md', 'Free', false)).toBeNull();
    expect(await renameProblem('/v', 'Dir/a.md', '  ', false)).toBeNull();
    expect(await renameProblem('/v', 'Dir/a.md', 'a', false)).toBeNull();
  });
});
