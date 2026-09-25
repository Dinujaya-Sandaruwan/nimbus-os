import { fileURLToPath, URL } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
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
