/**
 * App icons from the guest's icon themes, as image URLs the page can show.
 * Icon names are looked up the way freedesktop.org icon themes lay them
 * out, in the sizes that suit the Dock best first.
 */
import { fs } from '@/system/fs';

import { decodeXpm, type Pixels } from './xpm';

const ROOTS = ['/usr/share/icons', '/usr/local/share/icons'];
const PIXMAPS = '/usr/share/pixmaps';
/** Preferred sizes first: the Dock shows icons at up to 96 px on HiDPI screens. */
const SIZES = [
  '128x128',
  'scalable',
  '256x256',
  '96x96',
  '64x64',
  '512x512',
  '48x48',
  '32x32',
  '24x24',
  '16x16',
];
const TYPES: Record<string, string> = { png: 'image/png', svg: 'image/svg+xml', xpm: '' };

function extension(path: string): string {
  return path.slice(path.lastIndexOf('.') + 1).toLowerCase();
}

async function list(path: string) {
  try {
    return await fs.list(path);
  } catch {
    return [];
  }
}

/** Icon names to file paths, best first. */
export async function indexIcons(home: string): Promise<Map<string, string>> {
  const index = new Map<string, string>();
  const add = (directory: string, name: string) => {
    const dot = name.lastIndexOf('.');
    const type = name.slice(dot + 1).toLowerCase();
    if (dot <= 0 || !(type in TYPES)) return;
    const key = name.slice(0, dot);
    const known = index.get(key);
    // An XPM is only used when nothing better turns up.
    if (!known || (extension(known) === 'xpm' && type !== 'xpm')) {
      index.set(key, `${directory}/${name}`);
    }
  };

  for (const root of [`${home}/.local/share/icons`, ...ROOTS]) {
    const themes = (await list(root)).filter((entry) => entry.type === 'directory');
    // hicolor is every program's fallback theme, so it is searched first.
    themes.sort((a, b) => Number(b.name === 'hicolor') - Number(a.name === 'hicolor'));
    for (const theme of themes) {
      const sizes = new Set((await list(theme.path)).map((entry) => entry.name));
      for (const size of SIZES) {
        if (!sizes.has(size)) continue;
        const directory = `${theme.path}/${size}/apps`;
        for (const file of await list(directory)) add(directory, file.name);
      }
    }
  }
  for (const file of await list(PIXMAPS)) add(PIXMAPS, file.name);
  return index;
}

export async function pixelsToUrl({ width, height, data }: Pixels): Promise<string> {
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(data), width), 0, 0);
  return URL.createObjectURL(await canvas.convertToBlob({ type: 'image/png' }));
}

/** An image URL for an RGBA picture sent as base64 (window icons). */
export function rgbaToUrl(width: number, height: number, base64: string): Promise<string> {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return pixelsToUrl({ width, height, data: new Uint8ClampedArray(bytes.buffer) });
}

/** Image URLs of icon files, kept while the file is unchanged. */
const loaded = new Map<string, { mtime: number; url: Promise<string | null> }>();

async function load(path: string): Promise<string | null> {
  const type = extension(path);
  const bytes = await fs.read(path);
  if (type === 'xpm') {
    const pixels = decodeXpm(new TextDecoder().decode(bytes));
    return pixels ? pixelsToUrl(pixels) : null;
  }
  return URL.createObjectURL(new Blob([bytes], { type: TYPES[type] }));
}

/** The image URL for an icon name or path, or null when there is none. */
export async function iconUrl(icon: string, index: Map<string, string>): Promise<string | null> {
  const path = icon.startsWith('/') ? icon : index.get(icon.replace(/\.(png|svg|xpm)$/i, ''));
  if (!path || !(extension(path) in TYPES)) return null;
  try {
    const entry = await fs.stat(path);
    if (!entry) return null;
    const { mtime } = entry;
    const cached = loaded.get(path);
    if (cached?.mtime === mtime) return await cached.url;
    if (cached) {
      const old = await cached.url;
      if (old) URL.revokeObjectURL(old);
    }
    const url = load(path).catch(() => null);
    loaded.set(path, { mtime, url });
    return await url;
  } catch {
    return null;
  }
}
