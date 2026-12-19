import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Puts the site name from src/landing/config/site.ts into the hub page's title and meta tags, so it lives in one place. */
function siteName(): Plugin {
  const name = /SITE_NAME = '([^']*)'/.exec(readFileSync(resolve(__dirname, 'src/landing/config/site.ts'), 'utf8'))?.[1] ?? 'Family Games';
  return { name: 'site-name', transformIndexHtml: (html) => html.replaceAll('%SITE_NAME%', name) };
}

// Two pages: the games hub at "/" and the game at "/appachan/".
// The game's models load before it starts, so top-level await is used in main.ts.
export default defineConfig({
  plugins: [siteName()],
  build: {
    target: 'esnext',
    rollupOptions: { input: { hub: resolve(__dirname, 'index.html'), appachan: resolve(__dirname, 'appachan/index.html') } },
  },
  esbuild: { target: 'esnext' },
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
});
