import { defineConfig } from 'vite';

// The models load before the game starts, so top-level await is used in main.ts.
export default defineConfig({
  build: { target: 'esnext' },
  esbuild: { target: 'esnext' },
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
});
