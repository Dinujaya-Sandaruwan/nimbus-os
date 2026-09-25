import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import pkg from './package.json' with { type: 'json' };

// The network relay (apps/relay) is served under /relay/ in development and
// preview, so the app can reach it on its own origin.
const relayProxy = {
  '/relay': {
    target: process.env.NIMBUS_RELAY_TARGET ?? 'http://127.0.0.1:8787',
    ws: true,
    changeOrigin: false,
    rewrite: (path: string) => path.replace(/^\/relay/, ''),
  },
};

export default defineConfig({
  plugins: [react()],
  // One page with no client-side routes, so no index.html fallback: missing
  // files (an image that was never built) must be 404s, not HTML.
  appType: 'mpa',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: relayProxy,
  },
  preview: {
    proxy: relayProxy,
  },
  optimizeDeps: {
    // Only imported from the emulator worker, which Vite discovers late;
    // pre-bundling it up front avoids a full page reload on first boot.
    include: ['v86'],
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2023',
  },
});
