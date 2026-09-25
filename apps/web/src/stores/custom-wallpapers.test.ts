import 'fake-indexeddb/auto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CUSTOM_PREFIX, useCustomWallpapers } from './custom-wallpapers';

beforeEach(() => {
  useCustomWallpapers.setState({ items: [], loaded: false });
  // jsdom has no object URLs.
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }),
  );
});

describe('custom wallpapers', () => {
  it('stores images and loads them again', async () => {
    const setting = await useCustomWallpapers
      .getState()
      .add(new Blob(['png'], { type: 'image/png' }), 'Beach');
    expect(setting.startsWith(CUSTOM_PREFIX)).toBe(true);

    // A fresh page reads them back from IndexedDB.
    useCustomWallpapers.setState({ items: [], loaded: false });
    await useCustomWallpapers.getState().load();
    expect(useCustomWallpapers.getState().items.map((w) => w.name)).toEqual(['Beach']);
  });

  it('removes images', async () => {
    const setting = await useCustomWallpapers
      .getState()
      .add(new Blob(['png'], { type: 'image/png' }), 'Old');
    await useCustomWallpapers.getState().remove(setting.slice(CUSTOM_PREFIX.length));
    useCustomWallpapers.setState({ items: [], loaded: false });
    await useCustomWallpapers.getState().load();
    expect(useCustomWallpapers.getState().items.filter((w) => w.name === 'Old')).toEqual([]);
  });

  it('rejects files that are not images', async () => {
    await expect(
      useCustomWallpapers.getState().add(new Blob(['x'], { type: 'text/plain' }), 'Notes'),
    ).rejects.toThrow(/not an image/);
  });
});
