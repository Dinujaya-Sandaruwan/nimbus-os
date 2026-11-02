import { describe, expect, it } from 'vitest';

import { sortedRecent, withRecentFile, type RecentFile } from './recent';

describe('recent files', () => {
  it('moves a file used again to the top, keeping its pin', () => {
    const list: RecentFile[] = [
      { path: '/a.docx', used: 3 },
      { path: '/b.docx', used: 2, pinned: true },
    ];
    expect(withRecentFile(list, '/b.docx', 9)).toEqual([
      { path: '/b.docx', used: 9, pinned: true },
      { path: '/a.docx', used: 3 },
    ]);
  });

  it('lets the oldest unpinned files go past 25, never a pinned one', () => {
    let list: RecentFile[] = [{ path: '/pinned.docx', used: 0, pinned: true }];
    for (let i = 1; i <= 30; i++) list = withRecentFile(list, `/${String(i)}.docx`, i);
    expect(list).toHaveLength(25);
    expect(list.some((file) => file.path === '/pinned.docx')).toBe(true);
    expect(list.some((file) => file.path === '/6.docx')).toBe(false);
    expect(list[0]?.path).toBe('/30.docx');
  });

  it('lists pinned files first', () => {
    const sorted = sortedRecent([
      { path: '/new.docx', used: 5 },
      { path: '/old.docx', used: 1, pinned: true },
    ]);
    expect(sorted.map((file) => file.path)).toEqual(['/old.docx', '/new.docx']);
  });
});
