import { relative } from 'node:path';

import type { Plugin } from 'vite';

/** An app's loader, as `load: () => import('./files/FilesApp')` or `const load = () => import(...)`. */
const LOADER = /\b(load\s*[:=]\s*\(\)\s*=>\s*)import\(\s*'([^']+)'\s*\)/g;

/** The file an app's loaders are written in. */
export const isManifestFile = (id: string): boolean =>
  /\/src\/apps\/(registry|(games|linux)\/manifests)\.ts$/.test(id.split('?')[0] ?? '');

/**
 * Rewrites an app's loaders so that the module graph doesn't see them, leaving
 * everything else as it was. `resolve` gives the address the browser asks for.
 */
export async function hideLoaders(
  code: string,
  resolve: (specifier: string) => Promise<string | null>,
): Promise<string> {
  const addresses = new Map<string, string | null>();
  for (const [, , specifier] of code.matchAll(LOADER)) {
    if (specifier) addresses.set(specifier, await resolve(specifier));
  }
  return code.replace(LOADER, (whole: string, start: string, specifier: string) => {
    const address = addresses.get(specifier);
    return address
      ? `${start}import(/* @vite-ignore */ String(${JSON.stringify(address)}))`
      : whole;
  });
}

/**
 * Keeps one copy of the desktop's state while developing.
 *
 * Every app imports the window store, which reaches the registry, which imports
 * every app: a cycle. When an app hot-updates, Vite marks all that imports it as
 * changed, so the updated app re-imports fresh copies of the registry and the
 * window store. Windows it opens from then on land in a store nothing draws, and
 * a double-click in Files does nothing until the page reloads. Without the
 * loaders in the graph an app has nothing above it to mark.
 *
 * Builds need the plain `import()` to split the apps into chunks, and tests don't
 * hot-update, so this only runs on the development server.
 */
export function lazyApps(): Plugin {
  let root = '';
  return {
    name: 'pepol:lazy-apps',
    enforce: 'pre',
    apply: (_config, { command, mode }) => command === 'serve' && mode !== 'test',
    configResolved(config) {
      root = config.root;
    },
    async transform(code, id) {
      if (!isManifestFile(id)) return null;
      const hidden = await hideLoaders(code, async (specifier) => {
        const resolved = await this.resolve(specifier, id);
        return resolved ? `/${relative(root, resolved.id.split('?')[0] ?? '')}` : null;
      });
      return hidden === code ? null : { code: hidden, map: null };
    },
  };
}
