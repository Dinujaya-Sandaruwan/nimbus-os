import { describe, expect, it } from 'vitest';

import { hideLoaders, isManifestFile } from './lazy-apps-plugin.ts';

const resolve = (specifier: string) =>
  Promise.resolve(specifier === './missing' ? null : `/src/apps/${specifier.slice(2)}.tsx`);

describe('hiding app loaders from the module graph', () => {
  it('turns a manifest loader into an import Vite cannot follow', async () => {
    const code = "{ id: 'files', load: () => import('./files/FilesApp'), single: true }";
    expect(await hideLoaders(code, resolve)).toBe(
      `{ id: 'files', load: () => import(/* @vite-ignore */ String("/src/apps/files/FilesApp.tsx")), single: true }`,
    );
  });

  it('handles a loader kept in a variable, and several in one file', async () => {
    const code = "const load = () => import('./LinuxApp');\nload: () => import('./a/A'),";
    const hidden = await hideLoaders(code, resolve);
    expect(hidden).toContain(
      'const load = () => import(/* @vite-ignore */ String("/src/apps/LinuxApp.tsx"));',
    );
    expect(hidden).toContain('load: () => import(/* @vite-ignore */ String("/src/apps/a/A.tsx")),');
  });

  it('leaves other imports, and loaders it cannot resolve, alone', async () => {
    const code = "const x = () => import('./other');\nload: () => import('./missing'),";
    expect(await hideLoaders(code, resolve)).toBe(code);
  });

  it('only looks at the files that hold loaders', () => {
    expect(isManifestFile('/w/src/apps/registry.ts')).toBe(true);
    expect(isManifestFile('/w/src/apps/games/manifests.ts?t=1')).toBe(true);
    expect(isManifestFile('/w/src/apps/linux/manifests.ts')).toBe(true);
    expect(isManifestFile('/w/src/apps/files/FilesApp.tsx')).toBe(false);
  });
});
