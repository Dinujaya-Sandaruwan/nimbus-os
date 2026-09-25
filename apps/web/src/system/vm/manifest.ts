/** Shape of tools/image/out/manifest.json, written by write-manifest.mjs. */
export interface ImageFile {
  url: string;
  size: number;
}

export interface ImageManifest {
  format: 1;
  builtAt: string;
  alpine: string;
  kernel: string;
  /** Login name of the default desktop user. */
  user: string;
  /** Emulator options; a snapshot only restores with identical settings. */
  v86: Record<string, unknown> & { memory_size: number };
  files: {
    bzImage: ImageFile;
    rootfs: ImageFile & { base: string };
    state?: ImageFile;
  };
}

/**
 * Shown when there is no image to boot. Source archives and fresh clones
 * have none: the image is built separately (tools/image) or copied in.
 */
export const MISSING_IMAGE_MESSAGE =
  'The Linux system image is missing. Build it with `sudo pnpm image:build` on an x86-64 ' +
  'Linux machine, or copy a prebuilt image into apps/web/public/images/.';

export async function loadManifest(baseUrl: string): Promise<ImageManifest> {
  const response = await fetch(new URL('manifest.json', baseUrl), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${MISSING_IMAGE_MESSAGE} (HTTP ${response.status})`);
  // Servers that answer unknown paths with the app's index.html (single-page
  // app fallbacks) return 200 and HTML instead of a 404.
  const text = await response.text();
  if (/^\s*</.test(text)) throw new Error(MISSING_IMAGE_MESSAGE);
  let manifest: { format?: unknown };
  try {
    manifest = JSON.parse(text) as { format?: unknown };
  } catch {
    throw new Error('The Linux image’s manifest.json is damaged. Rebuild the image.');
  }
  if (manifest.format !== 1) {
    throw new Error(`Unsupported image manifest format ${String(manifest.format)}`);
  }
  return manifest as ImageManifest;
}
