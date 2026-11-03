import { beforeEach, describe, expect, it } from 'vitest';

import { forgetVault, loadRecentVaults, rememberVault, withRecent } from './recents';

describe('recent vaults', () => {
  beforeEach(() => localStorage.clear());

  it('puts the newest first without repeating one', () => {
    expect(withRecent(['/a', '/b'], '/b')).toEqual(['/b', '/a']);
    expect(withRecent(['/a', '/b'], '/c')).toEqual(['/c', '/a', '/b']);
  });

  it('keeps only the last few', () => {
    const many = ['/1', '/2', '/3', '/4', '/5', '/6', '/7', '/8'];
    const list = withRecent(many, '/new');
    expect(list).toHaveLength(8);
    expect(list).not.toContain('/8');
  });

  it('remembers across calls and forgets when asked', () => {
    rememberVault('/a');
    rememberVault('/b');
    expect(loadRecentVaults()).toEqual(['/b', '/a']);
    forgetVault('/b');
    expect(loadRecentVaults()).toEqual(['/a']);
  });

  it('copes with something else having been stored there', () => {
    localStorage.setItem('vault:recent-vaults', 'not json');
    expect(loadRecentVaults()).toEqual([]);
    localStorage.setItem('vault:recent-vaults', '{"a":1}');
    expect(loadRecentVaults()).toEqual([]);
    localStorage.setItem('vault:recent-vaults', '["/a",3]');
    expect(loadRecentVaults()).toEqual(['/a']);
  });
});
