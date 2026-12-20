// Runs the Christmas Friend server inside the dev server. Groups are kept in node_modules/.cache/friend.json.
//   FRIEND_NOW=2026-12-25T00:01:00 pretends it is that time in India when the server starts.
import { resolve } from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import { createFriend } from '../../shared/friend/server';
import { fileStore } from './roulette-dev';

export function friendDev(): Plugin {
  return {
    name: 'friend-dev',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '');
      const shift = env.FRIEND_NOW ? Date.parse(`${env.FRIEND_NOW}+05:30`) - Date.now() : 0;
      const ask = createFriend({ store: fileStore(resolve(server.config.root, 'node_modules/.cache/friend.json')), now: () => Date.now() + shift });
      server.middlewares.use('/friend-live', (request, response) => {
        let raw = '';
        request.on('data', (part) => { if (raw.length < 10_000) raw += part; });
        request.on('end', () => {
          ask(raw).then((answer) => { response.setHeader('content-type', 'application/json'); response.end(JSON.stringify(answer)); })
            .catch((e) => { console.error('friend', e); response.statusCode = 500; response.end(); });
        });
      });
    },
  };
}
