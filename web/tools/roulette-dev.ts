// Runs the Resolution Roulette server inside the dev server, so the game works before anything is on AWS.
// Rooms and tins live in memory and are gone when the dev server stops.
//   OPENROUTER_API_KEY in web/.env.local turns on the AI prophecies. It has no VITE_ prefix, so it never reaches the browser.
//   ROULETTE_NOW=2026-12-31T23:59:30 pretends it is that time in India when the server starts.
import { loadEnv, type Plugin } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { DEFAULT_MODEL, openRouterProphet } from '../../shared/roulette/host';
import { createRoulette, memoryStore, type Post } from '../../shared/roulette/server';

export const ROULETTE_PATH = '/roulette-live';

export function rouletteDev(): Plugin {
  return {
    name: 'roulette-dev',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '');
      const shift = env.ROULETTE_NOW ? Date.parse(`${env.ROULETTE_NOW}+05:30`) - Date.now() : 0;
      const game = createRoulette({
        store: memoryStore(),
        now: () => Date.now() + shift,
        prophet: env.OPENROUTER_API_KEY ? openRouterProphet(env.OPENROUTER_API_KEY, env.OPENROUTER_MODEL || DEFAULT_MODEL) : undefined,
      });
      const sockets = new Map<string, WebSocket>();
      const post: Post = async (id, data) => {
        const socket = sockets.get(id);
        if (socket?.readyState !== 1) return false;
        socket.send(data);
        return true;
      };
      const wss = new WebSocketServer({ noServer: true });
      let count = 0;
      server.httpServer?.on('upgrade', (request, socket, head) => {
        if (request.url !== ROULETTE_PATH) return; // the rest belongs to Vite
        wss.handleUpgrade(request, socket, head, (ws) => {
          const id = `c${++count}`;
          sockets.set(id, ws);
          ws.on('message', (data) => { game.receive(id, String(data), post).catch((e) => console.error('roulette', e)); });
          ws.on('close', () => { sockets.delete(id); game.leave(id, post).catch((e) => console.error('roulette', e)); });
        });
      });
    },
  };
}
