// Runs the Resolution Roulette server inside the dev server, so the game works before anything is on AWS.
// Rooms and tins are kept in node_modules/.cache/roulette.json, so a sealed tin is still there after a restart.
//   OPENROUTER_API_KEY in web/.env.local turns on the AI prophecies. It has no VITE_ prefix, so it never reaches the browser.
//   ROULETTE_NOW=2026-12-31T23:59:30 pretends it is that time in India when the server starts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { loadEnv, type Plugin } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { DEFAULT_MODEL, openRouterProphet } from '../../shared/roulette/host';
import { createRoulette, memoryStore, type Memory, type Post } from '../../shared/roulette/server';

export const ROULETTE_PATH = '/roulette-live';

/** The memory store, written to a file shortly after each change. Connections are left out: they end with the server. */
export function fileStore(file: string) {
  let all: Memory = new Map();
  try { if (existsSync(file)) all = new Map(JSON.parse(readFileSync(file, 'utf8'))); } catch (e) { console.warn('Starting with no saved tins', e); }
  let timer: ReturnType<typeof setTimeout> | undefined;
  return memoryStore(all, () => {
    timer ??= setTimeout(() => {
      timer = undefined;
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify([...all].filter(([key]) => !key.startsWith('CONN#'))));
    }, 300);
  });
}

export function rouletteDev(): Plugin {
  return {
    name: 'roulette-dev',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '');
      const shift = env.ROULETTE_NOW ? Date.parse(`${env.ROULETTE_NOW}+05:30`) - Date.now() : 0;
      const game = createRoulette({
        store: fileStore(resolve(server.config.root, 'node_modules/.cache/roulette.json')),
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
      server.httpServer?.on('upgrade', (request, socket, head) => {
        if (request.url !== ROULETTE_PATH) return; // the rest belongs to Vite
        wss.handleUpgrade(request, socket, head, (ws) => {
          const id = randomUUID();
          sockets.set(id, ws);
          ws.on('message', (data) => { game.receive(id, String(data), post).catch((e) => console.error('roulette', e)); });
          ws.on('close', () => { sockets.delete(id); game.leave(id, post).catch((e) => console.error('roulette', e)); });
        });
      });
    },
  };
}
