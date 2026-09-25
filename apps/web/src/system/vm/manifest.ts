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

export async function loadManifest(baseUrl: string): Promise<ImageManifest> {
  const response = await fetch(new URL('manifest.json', baseUrl), { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(
      `The Linux image is missing (HTTP ${response.status}). Run \`sudo pnpm image:build\` first.`,
    );
  }
  const manifest = (await response.json()) as { format?: unknown };
  if (manifest.format !== 1) {
    throw new Error(`Unsupported image manifest format ${String(manifest.format)}`);
  }
  return manifest as ImageManifest;
}
