import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { chrillionDev } from './tools/chrillion-dev';
import { friendDev } from './tools/friend-dev';
import { packModels } from './tools/pack-models';
import { rouletteDev } from './tools/roulette-dev';

// Six pages: the landing page at "/", and the games at "/appachan/", "/roulette/", "/chrillion/", "/grinch/" and "/friend/".
// The Appachan game's models load before it starts, so top-level await is used in main.ts.
export default defineConfig({
  plugins: [rouletteDev(), chrillionDev(), friendDev(), packModels()],
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        landing: resolve(__dirname, 'index.html'), appachan: resolve(__dirname, 'appachan/index.html'),
        roulette: resolve(__dirname, 'roulette/index.html'), chrillion: resolve(__dirname, 'chrillion/index.html'),
        grinch: resolve(__dirname, 'grinch/index.html'), friend: resolve(__dirname, 'friend/index.html'),
      },
    },
  },
  esbuild: { target: 'esnext' },
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
});
