import { describe, expect, it, vi } from 'vitest';

import type { AppManifest } from '@/apps/types';

import { fs, type FileEntry } from './fs';
import { listingCache } from './fs/listing-cache';
import { launchApp } from './launch';
import { appsFor, openPath, rankApps } from './open';

vi.mock('./launch', () => ({ launchApp: vi.fn() }));

const app = (id: string, extra: Partial<AppManifest>): AppManifest => ({
  id,
  name: id,
  icon: () => null,
  description: '',
  load: () => Promise.resolve({ default: () => null }),
  window: { width: 100, height: 100 },
  ...extra,
});

describe('rankApps', () => {
  const code = app('code', { opens: ['text', 'data'] });
  const sheets = app('sheets', { opens: ['spreadsheet', 'data'], prefers: ['data'] });
  const viewer = app('viewer', { opens: ['image'] });

  it('keeps only the apps that open a category, in registry order', () => {
    expect(rankApps([code, sheets, viewer], 'text').map((a) => a.id)).toEqual(['code']);
    expect(rankApps([code, sheets, viewer], 'image').map((a) => a.id)).toEqual(['viewer']);
  });

  it('puts an app that prefers a category ahead of earlier ones', () => {
    expect(rankApps([code, sheets, viewer], 'data').map((a) => a.id)).toEqual(['sheets', 'code']);
  });

  it("ignores a preference for a category the app doesn't open", () => {
    const odd = app('odd', { prefers: ['text'] });
    expect(rankApps([code, odd], 'text').map((a) => a.id)).toEqual(['code']);
  });
});

describe('appsFor', () => {
  const file = (name: string) => ({ name, type: 'file' as const, mode: 0o644 });

  it('opens EPUBs in Books', () => {
    expect(appsFor(file('novel.epub'))[0]?.id).toBe('books');
  });

  it('opens PDFs in Books first and keeps Viewer on offer', () => {
    const ids = appsFor(file('paper.pdf')).map((candidate) => candidate.id);
    expect(ids[0]).toBe('books');
    expect(ids).toContain('viewer');
  });

  it('opens CSV and workbooks in Sheets first', () => {
    expect(appsFor(file('sales.csv'))[0]?.id).toBe('sheets');
    expect(appsFor(file('sales.csv')).map((a) => a.id)).toContain('editor');
    expect(appsFor(file('budget.xlsx'))[0]?.id).toBe('sheets');
  });
});

describe('openPath', () => {
  const folder = (name: string) => ({ name, type: 'directory', mode: 0o755 }) as FileEntry;

  it('opens a vault in Vault and any other folder in Files', async () => {
    vi.mocked(launchApp).mockClear();
    vi.spyOn(fs, 'stat').mockImplementation((path) =>
      Promise.resolve(path.endsWith('.obsidian') ? null : folder('x')),
    );
    await openPath('/n/Plain');
    expect(launchApp).toHaveBeenLastCalledWith('files', { path: '/n/Plain' });

    listingCache.set('/n/Notes', [folder('.obsidian')]);
    await openPath('/n/Notes');
    expect(launchApp).toHaveBeenLastCalledWith('vault', { path: '/n/Notes' });
    listingCache.clear();
  });
});
