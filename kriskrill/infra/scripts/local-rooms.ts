// Rooms without AWS, for development or as a backup at a demo:  npm --prefix infra run rooms
// Then set VITE_WS_URL=ws://localhost:8787 in web/.env.local. Runs the same relay as the Lambda.
import { randomUUID } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { memoryRelay } from './memory-relay';

const port = 8787;
const relay = memoryRelay();
const sockets = new Map<string, WebSocket>();
const post = async (id: string, data: string) => {
  const socket = sockets.get(id);
  socket?.send(data);
  return Boolean(socket);
};
new WebSocketServer({ port }).on('connection', (socket) => {
  const id = randomUUID();
  sockets.set(id, socket);
  socket.on('message', (data) => void relay.receive(id, data.toString(), post));
  socket.on('close', () => { sockets.delete(id); void relay.leave(id, post); });
  socket.on('error', () => socket.close());
});
console.log(`Rooms on ws://localhost:${port}`);
