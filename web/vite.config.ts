import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { krisKrill } from './tools/kriskrill';
import { rouletteDev } from './tools/roulette-dev';

// Three pages: the landing page at "/", and the games at "/appachan/" and "/roulette/". KrisKrill is added at "/kriskrill/" from its own folder.
// The game's models load before it starts, so top-level await is used in main.ts.
export default defineConfig({
  plugins: [rouletteDev(), krisKrill()],
  build: {
    target: 'esnext',
    rollupOptions: { input: { landing: resolve(__dirname, 'index.html'), appachan: resolve(__dirname, 'appachan/index.html'), roulette: resolve(__dirname, 'roulette/index.html') } },
  },
  esbuild: { target: 'esnext' },
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
});
