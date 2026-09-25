import { describe, expect, it } from 'vitest';

import { mergeMenus } from './app-menus';

describe('mergeMenus', () => {
  const defaults = [
    { label: 'File', entries: [{ label: 'Close Window' }] },
    { label: 'Window', entries: [] },
  ];

  it('prepends entries to menus with the same label', () => {
    const merged = mergeMenus(defaults, [{ label: 'File', entries: [{ label: 'Save' }] }]);
    expect(merged[0]?.entries.map((e) => ('label' in e ? e.label : '—'))).toEqual([
      'Save',
      '—',
      'Close Window',
    ]);
  });

  it('replaces menus that ask to', () => {
    const merged = mergeMenus(defaults, [
      { label: 'File', entries: [{ label: 'Save' }], replace: true },
    ]);
    expect(merged[0]?.entries.map((e) => ('label' in e ? e.label : '—'))).toEqual(['Save']);
  });

  it('inserts new menus before the Window menu', () => {
    const merged = mergeMenus(defaults, [{ label: 'Shell', entries: [] }]);
    expect(merged.map((m) => m.label)).toEqual(['File', 'Shell', 'Window']);
  });

  it('does not mutate the defaults', () => {
    mergeMenus(defaults, [{ label: 'File', entries: [{ label: 'Save' }] }]);
    expect(defaults[0]?.entries).toHaveLength(1);
  });
});
