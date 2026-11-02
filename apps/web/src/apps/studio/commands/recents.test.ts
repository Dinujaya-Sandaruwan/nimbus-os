import { beforeEach, describe, expect, it } from 'vitest';

import { recentFiles, rememberFile } from './recents';

describe('recent files', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the newest first without repeats, up to eight', () => {
    for (let i = 0; i < 10; i++) rememberFile(`/f${i}.png`);
    rememberFile('/f5.png');
    const list = recentFiles();
    expect(list[0]).toBe('/f5.png');
    expect(list).toHaveLength(8);
    expect(new Set(list).size).toBe(8);
  });

  it('copes with junk in storage', () => {
    localStorage.setItem('nimbus.studio.recent', '{nope');
    expect(recentFiles()).toEqual([]);
  });
});
