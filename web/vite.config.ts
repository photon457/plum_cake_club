import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { chrillionDev } from './tools/chrillion-dev';
import { rouletteDev } from './tools/roulette-dev';

// Four pages: the landing page at "/", and the games at "/appachan/", "/roulette/" and "/chrillion/".
// The Appachan game's models load before it starts, so top-level await is used in main.ts.
export default defineConfig({
  plugins: [rouletteDev(), chrillionDev()],
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        landing: resolve(__dirname, 'index.html'), appachan: resolve(__dirname, 'appachan/index.html'),
        roulette: resolve(__dirname, 'roulette/index.html'), chrillion: resolve(__dirname, 'chrillion/index.html'),
      },
    },
  },
  esbuild: { target: 'esnext' },
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
});
