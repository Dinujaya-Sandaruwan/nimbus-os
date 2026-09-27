import { fileURLToPath, URL } from 'node:url';

import { mergeConfig } from 'vite';
import { defineConfig } from 'vitest/config';

import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      alias: {
        // Only exported for browsers, which the tests' jsdom isn't to Vite.
        'vscode-jsonrpc/browser': fileURLToPath(
          new URL('./node_modules/vscode-jsonrpc/lib/browser/main.js', import.meta.url),
        ),
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
      restoreMocks: true,
    },
  }),
);
