import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Two pages: the landing page at "/" and the game at "/appachan/".
// The game's models load before it starts, so top-level await is used in main.ts.
export default defineConfig({
  build: {
    target: 'esnext',
    rollupOptions: { input: { landing: resolve(__dirname, 'index.html'), appachan: resolve(__dirname, 'appachan/index.html') } },
  },
  esbuild: { target: 'esnext' },
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
});
