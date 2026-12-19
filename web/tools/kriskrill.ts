// KrisKrill keeps its own folder and settings (../kriskrill). This puts it on the same site, at /kriskrill/:
// while developing, its pages are served from the same port; when building, it goes into dist/kriskrill.
import { resolve } from 'node:path';
import { build, createServer, type Plugin } from 'vite';

const BASE = '/kriskrill/';
const root = resolve(import.meta.dirname, '../../kriskrill/web');

export function krisKrill(): Plugin {
  let outDir = '', building = false;
  return {
    name: 'kriskrill',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir, 'kriskrill');
      building = config.command === 'build' && !process.env.VITEST;
    },
    async configureServer(server) {
      if (process.env.VITEST) return;
      const game = await createServer({ root, base: BASE, configFile: false, server: { middlewareMode: true, hmr: server.httpServer ? { server: server.httpServer as never } : false } });
      server.httpServer?.on('close', () => { void game.close(); });
      server.middlewares.use((request, response, next) => {
        const [path, query] = (request.url ?? '').split('?');
        if (`${path}/` === BASE) { response.writeHead(302, { location: BASE + (query ? `?${query}` : '') }); response.end(); return; }
        if (path.startsWith(BASE)) game.middlewares(request, response, next); else next();
      });
    },
    async closeBundle() {
      if (building) await build({ root, base: BASE, configFile: false, build: { outDir, emptyOutDir: true } });
    },
  };
}
