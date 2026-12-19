// Runs Chrillion's judge and rooms inside the dev server, so the whole game works before anything is on AWS.
//   OPENROUTER_API_KEY in web/.env.local turns on the AI judge. It has no VITE_ prefix, so it never reaches the browser.
//   OPENROUTER_MODEL there picks another model.
import { randomUUID } from 'node:crypto';
import { loadEnv, type Plugin } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { DEFAULT_MODEL, createJudge, memoryNotebook, openRouterReferee } from '../../shared/chrillion/judge';
import { MAX_MESSAGE } from '../../shared/chrillion/protocol';
import { type Post, memoryRelay } from '../../shared/chrillion/relay';

export const ROOMS_PATH = '/chrillion-live';
export const JUDGE_PATH = '/chrillion-api/answer';

export function chrillionDev(): Plugin {
  return {
    name: 'chrillion-dev',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '');
      const judge = createJudge(memoryNotebook(), env.OPENROUTER_API_KEY ? openRouterReferee(env.OPENROUTER_API_KEY, env.OPENROUTER_MODEL || DEFAULT_MODEL) : undefined);
      server.middlewares.use(JUDGE_PATH, (request, response) => {
        let text = '';
        request.on('data', (part) => { if (text.length < 1000) text += part; });
        request.on('end', async () => {
          let body: unknown;
          try { body = JSON.parse(text); } catch { /* refused by the judge */ }
          const ruling = await judge(body);
          response.writeHead(ruling.status, { 'content-type': 'application/json' });
          response.end(JSON.stringify(ruling.body));
        });
      });

      const relay = memoryRelay();
      const sockets = new Map<string, WebSocket>();
      const post: Post = async (id, data) => {
        const socket = sockets.get(id);
        if (socket?.readyState !== 1) return false;
        socket.send(data);
        return true;
      };
      const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE * 4 });
      server.httpServer?.on('upgrade', (request, socket, head) => {
        if (request.url !== ROOMS_PATH) return; // the rest belongs to Vite and the other games
        wss.handleUpgrade(request, socket, head, (ws) => {
          const id = randomUUID();
          sockets.set(id, ws);
          ws.on('message', (data) => { relay.receive(id, String(data), post).catch((e) => console.error('chrillion', e)); });
          ws.on('close', () => { sockets.delete(id); relay.leave(id, post).catch((e) => console.error('chrillion', e)); });
          ws.on('error', () => ws.close());
        });
      });
    },
  };
}
