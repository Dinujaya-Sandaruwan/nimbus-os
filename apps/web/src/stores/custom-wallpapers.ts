/**
 * Wallpapers people add themselves. The images are kept in IndexedDB (they
 * can be several megabytes) and referred to from settings as `custom:<id>`.
 */
import { del, get, set } from 'idb-keyval';
import { create } from 'zustand';

const INDEX_KEY = 'nimbus.wallpapers';
const imageKey = (id: string) => `nimbus.wallpaper.${id}`;
const MAX_BYTES = 25 * 1024 * 1024;

export const CUSTOM_PREFIX = 'custom:';

export interface CustomWallpaper {
  id: string;
  name: string;
  /** Object URL of the image, valid for this page. */
  url: string;
}

interface CustomWallpapersState {
  items: CustomWallpaper[];
  loaded: boolean;
  load: () => Promise<void>;
  add: (image: Blob, name: string) => Promise<string>;
  remove: (id: string) => Promise<void>;
}

/** Stored as bytes plus type: plain data survives every IndexedDB implementation. */
interface StoredImage {
  type: string;
  data: ArrayBuffer;
}

async function readImage(id: string): Promise<Blob | null> {
  const stored = await get<StoredImage>(imageKey(id));
  return stored ? new Blob([stored.data], { type: stored.type }) : null;
}

async function readIndex(): Promise<{ id: string; name: string }[]> {
  return (await get<{ id: string; name: string }[]>(INDEX_KEY)) ?? [];
}

export const useCustomWallpapers = create<CustomWallpapersState>()((setState, getState) => ({
  items: [],
  loaded: false,

  async load() {
    if (getState().loaded) return;
    const index = await readIndex();
    const items: CustomWallpaper[] = [];
    for (const entry of index) {
      const blob = await readImage(entry.id);
      if (blob) items.push({ ...entry, url: URL.createObjectURL(blob) });
    }
    setState({ items, loaded: true });
  },

  async add(image, name) {
    if (!image.type.startsWith('image/')) throw new Error('That file is not an image.');
    if (image.size > MAX_BYTES) throw new Error('The image is too large (the limit is 25 MB).');
    await getState().load();
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const stored: StoredImage = { type: image.type, data: await image.arrayBuffer() };
    await set(imageKey(id), stored);
    await set(INDEX_KEY, [...(await readIndex()), { id, name }]);
    setState((s) => ({ items: [...s.items, { id, name, url: URL.createObjectURL(image) }] }));
    return `${CUSTOM_PREFIX}${id}`;
  },

  async remove(id) {
    await del(imageKey(id));
    await set(
      INDEX_KEY,
      (await readIndex()).filter((entry) => entry.id !== id),
    );
    setState((s) => {
      const gone = s.items.find((item) => item.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return { items: s.items.filter((item) => item.id !== id) };
    });
  },
}));
