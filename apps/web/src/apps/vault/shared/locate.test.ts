import { describe, expect, it } from 'vitest';

import { FakeIo } from './data/fake-io';
import { locateVault } from './locate';

const io = new FakeIo({
  '/home/u/V/.obsidian/app.json': '{}',
  '/home/u/V/Top.md': '',
  '/home/u/V/Deep/Down/Note.md': '',
  '/home/u/Plain/Note.md': '',
});

describe('locateVault', () => {
  it('opens a vault folder as itself', async () => {
    expect(await locateVault('/home/u/V', io)).toEqual({ root: '/home/u/V', note: null });
    expect(await locateVault('/home/u/V/', io)).toEqual({ root: '/home/u/V', note: null });
  });

  it('climbs to the vault from a folder inside it', async () => {
    expect(await locateVault('/home/u/V/Deep/Down', io)).toEqual({ root: '/home/u/V', note: null });
  });

  it('opens a note at its vault, with the path from the root', async () => {
    expect(await locateVault('/home/u/V/Top.md', io)).toEqual({
      root: '/home/u/V',
      note: 'Top.md',
    });
    expect(await locateVault('/home/u/V/Deep/Down/Note.md', io)).toEqual({
      root: '/home/u/V',
      note: 'Deep/Down/Note.md',
    });
  });

  it('opens a note outside any vault in its own folder', async () => {
    expect(await locateVault('/home/u/Plain/Note.md', io)).toEqual({
      root: '/home/u/Plain',
      note: 'Note.md',
    });
  });

  it('opens a plain folder as itself', async () => {
    expect(await locateVault('/home/u/Plain', io)).toEqual({ root: '/home/u/Plain', note: null });
  });

  it('takes a missing path for a folder that may yet appear', async () => {
    expect(await locateVault('/home/u/Nope', io)).toEqual({ root: '/home/u/Nope', note: null });
  });
});
