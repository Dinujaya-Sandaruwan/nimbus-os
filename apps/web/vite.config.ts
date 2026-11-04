import { realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

import { lazyApps } from './lazy-apps-plugin.ts';
import { lockVerifierFromEnv } from './lock-verifier.ts';
import { localPack } from './local-pack-plugin.ts';
import pkg from './package.json' with { type: 'json' };

// The speech runtime Books serves itself rather than fetching from a CDN. It is a
// dependency of a dependency, whose `exports` hide the files, so it's found by location.
const speechRuntime = join(
  dirname(realpathSync(createRequire(import.meta.url).resolve('kokoro-js'))),
  '../../@huggingface/transformers/dist',
);

// The network relay (apps/relay) is served under /relay/ in development and
// preview, so the app can reach it on its own origin.
const relayProxy = {
  '/relay': {
    target: process.env.PEPOL_RELAY_TARGET ?? 'http://127.0.0.1:8787',
    ws: true,
    changeOrigin: false,
    rewrite: (path: string) => path.replace(/^\/relay/, ''),
  },
};

/**
 * The Code app's workbench (monaco-vscode-api) injects its own styles, so
 * its CSS is imported as strings instead of being added to the page.
 */
const vscodeCssAsString: Plugin = {
  name: 'pepol:vscode-css-as-string',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!source.endsWith('.css')) return undefined;
    const resolved = await this.resolve(source, importer, options);
    if (
      resolved?.id.match(/node_modules\/(@codingame\/monaco-vscode|vscode|monaco-editor).*\.css$/)
    ) {
      return { ...resolved, id: `${resolved.id}?inline` };
    }
    return undefined;
  },
};

/**
 * Lets extensions open terminals. VS Code's browser extension hosts refuse
 * unless a remote server provides shells; here the machine does.
 */
const extensionTerminals: Plugin = {
  name: 'pepol:extension-terminals',
  transform: {
    filter: { id: /extHostTerminalService\.js(\?|$)/ },
    handler(code) {
      const check = 'this._hasRemoteAuthority = !!initData.remote.authority;';
      if (!code.includes(check)) {
        this.error('extHostTerminalService.js changed; update pepol:extension-terminals');
      }
      return code.replace(check, 'this._hasRemoteAuthority = true;');
    },
  },
};

export default defineConfig({
  plugins: [
    vscodeCssAsString,
    extensionTerminals,
    lazyApps(),
    localPack(fileURLToPath(new URL('./.books-pack', import.meta.url)), 'books'),
    localPack(fileURLToPath(new URL('./.documents-pack', import.meta.url)), 'documents'),
    localPack(fileURLToPath(new URL('./.videos-pack', import.meta.url)), 'videos'),
    localPack(fileURLToPath(new URL('./.music-pack', import.meta.url)), 'music'),
    react(),
  ],
  // One page with no client-side routes, so no index.html fallback: missing
  // files (an image that was never built) must be 404s, not HTML.
  appType: 'mpa',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __LOCK_VERIFIER__: JSON.stringify(
      lockVerifierFromEnv(fileURLToPath(new URL('.', import.meta.url))),
    ),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '#ort': speechRuntime,
    },
    // The workbench and its extensions must share one copy of the API.
    dedupe: ['vscode'],
  },
  // Listen on every interface so other devices on the LAN can open the app.
  server: {
    host: true,
    port: 5173,
    proxy: relayProxy,
  },
  preview: {
    host: true,
    proxy: relayProxy,
  },
  optimizeDeps: {
    // Both pages are scanned at start-up; a dependency found later, e.g.
    // when a Code window first loads, reloads the desktop with it.
    entries: ['index.html', 'code.html'],
    // Only imported from the emulator worker, which Vite discovers late;
    // pre-bundling it up front avoids a full page reload on first boot.
    // The workbench is thousands of modules; unbundled, the browser hangs.
    // The last two stop a full reload when its first workers start.
    // The speech model's runtime is only imported from Books' voice worker, equally late.
    include: [
      'v86',
      '@codingame/monaco-vscode-api',
      '@codingame/monaco-vscode-api/extensions',
      '@codingame/monaco-vscode-api/monaco',
      'vscode/localExtensionHost',
      '@codingame/monaco-vscode-language-detection-worker-service-override > @vscode/vscode-languagedetection',
      '@codingame/monaco-vscode-api > marked',
      'kokoro-js',
    ],
    // The local extension host is pre-bundled, so it is patched here too.
    rolldownOptions: {
      plugins: [extensionTerminals],
    },
  },
  worker: {
    format: 'es',
    plugins: () => [extensionTerminals],
  },
  build: {
    target: 'es2023',
    // Gives Safari its prefixed blur. Styles write only `backdrop-filter`: the minifier keeps just
    // the last of two spellings, and Chrome ignores the prefixed one.
    cssTarget: ['safari16.4'],
    rolldownOptions: {
      // The Code app's workbench runs in its own page, one per window.
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        code: fileURLToPath(new URL('./code.html', import.meta.url)),
      },
    },
  },
});
