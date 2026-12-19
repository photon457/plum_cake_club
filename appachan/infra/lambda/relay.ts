// The WebSocket relay: puts players in rooms and passes messages guest -> host and host -> guests.
// It never reads game data. The host's browser runs the game.
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { randomInt } from 'node:crypto';
import { MAX_COUSINS, MAX_MESSAGE, ROOM_CODE, type RelayMessage } from '../../shared/protocol';
import { clean } from './clean';

export interface Member { id: string; host: boolean }
export interface Store {
  /** Claims a room for its host. False if the code is taken. */
  open(room: string, id: string): Promise<boolean>;
  add(room: string, id: string): Promise<void>;
  roomOf(id: string): Promise<{ room: string; host: boolean } | null>;
  members(room: string): Promise<Member[]>;
  remove(room: string, members: Member[]): Promise<void>;
}
/** Sends to one connection. False if it is gone. */
export type Post = (id: string, data: string) => Promise<boolean>;

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
const ROUTE_MS = 2000; // who is in a room is remembered this long, so most messages skip the database

export function createRelay(store: Store, now = Date.now) {
  const routes = new Map<string, { room: string; host: boolean; to: string[]; until: number }>();
  const tell = (post: Post, id: string, message: RelayMessage) => post(id, JSON.stringify(message));

  async function leave(id: string, post: Post) {
    routes.delete(id);
    const mine = await store.roomOf(id);
    if (!mine) return;
    const members = await store.members(mine.room);
    if (mine.host) {
      await store.remove(mine.room, members);
      await Promise.all(members.filter((m) => !m.host).map((m) => tell(post, m.id, { type: 'closed' })));
    } else {
      await store.remove(mine.room, [{ id, host: false }]);
      const host = members.find((m) => m.host);
      if (host) await tell(post, host.id, { type: 'left', id });
    }
  }

  async function join(id: string, message: Record<string, unknown>, post: Post) {
    const refuse = (reason: string) => tell(post, id, { type: 'refused', reason });
    if (await store.roomOf(id)) return refuse('You are already in a room.');
    if (message.room === undefined) {
      for (let tries = 0; tries < 5; tries++) {
        const room = newCode();
        if (await store.open(room, id)) return tell(post, id, { type: 'joined', room, id });
      }
      return refuse('No room is free right now. Try again.');
    }
    const room = typeof message.room === 'string' ? message.room.toUpperCase() : '';
    const members = ROOM_CODE.test(room) ? await store.members(room) : [];
    const host = members.find((m) => m.host);
    if (!host) return refuse('There is no room with that code.');
    if (members.length >= MAX_COUSINS) return refuse('That room is full.');
    await store.add(room, id);
    await tell(post, id, { type: 'joined', room, id });
    return tell(post, host.id, { type: 'arrived', id, name: clean(message.name, 20).trim() || 'Cousin' });
  }

  async function pass(id: string, raw: string, message: Record<string, unknown>, post: Post) {
    let route = routes.get(id);
    if (!route || route.until < now()) {
      const mine = await store.roomOf(id);
      if (!mine) return;
      const to = (await store.members(mine.room)).filter((m) => m.host !== mine.host).map((m) => m.id);
      route = { ...mine, to, until: now() + ROUTE_MS };
      routes.set(id, route);
    }
    // `from` is set here, last, so a guest cannot pretend to be someone else or the relay.
    const data = route.host ? raw : JSON.stringify({ ...message, from: id });
    const there = await Promise.all(route.to.map((to) => post(to, data)));
    const gone = route.to.filter((_, i) => !there[i]);
    if (gone.length) routes.delete(id);
    for (const to of gone) await leave(to, post);
  }

  return {
    leave,
    async receive(id: string, raw: string, post: Post): Promise<void> {
      if (raw.length > MAX_MESSAGE) return;
      let message: unknown;
      try { message = JSON.parse(raw); } catch { return; }
      if (!message || typeof message !== 'object' || Array.isArray(message)) return;
      const m = message as Record<string, unknown>;
      if (m.type === 'join') await join(id, m, post);
      else if (m.type !== 'alive') await pass(id, raw, m, post); // `alive` only keeps the connection open
    },
  };
}

// ----- AWS -----
const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TableName = process.env.TABLE ?? '';
const seconds = () => Math.floor(Date.now() / 1000);
const ttl = () => seconds() + 3 * 3600; // API Gateway closes every connection within two hours

const dynamo: Store = {
  async open(room, id) {
    try {
      await db.send(new PutCommand({
        TableName, Item: { pk: `ROOM#${room}`, sk: 'HOST', id, ttl: ttl() },
        ConditionExpression: 'attribute_not_exists(pk) OR #ttl < :now', ExpressionAttributeNames: { '#ttl': 'ttl' }, ExpressionAttributeValues: { ':now': seconds() },
      }));
    } catch (error) {
      if ((error as Error).name === 'ConditionalCheckFailedException') return false;
      throw error;
    }
    await db.send(new PutCommand({ TableName, Item: { pk: `CONN#${id}`, sk: 'META', room, host: true, ttl: ttl() } }));
    return true;
  },
  async add(room, id) {
    await Promise.all([
      db.send(new PutCommand({ TableName, Item: { pk: `ROOM#${room}`, sk: `GUEST#${id}`, id, ttl: ttl() } })),
      db.send(new PutCommand({ TableName, Item: { pk: `CONN#${id}`, sk: 'META', room, host: false, ttl: ttl() } })),
    ]);
  },
  async roomOf(id) {
    const { Item } = await db.send(new GetCommand({ TableName, Key: { pk: `CONN#${id}`, sk: 'META' }, ConsistentRead: true }));
    return Item ? { room: Item.room, host: Item.host } : null;
  },
  async members(room) {
    const { Items = [] } = await db.send(new QueryCommand({
      TableName, KeyConditionExpression: 'pk = :room', ExpressionAttributeValues: { ':room': `ROOM#${room}` }, ConsistentRead: true,
    }));
    return Items.filter((i) => i.ttl > seconds()).map((i) => ({ id: i.id, host: i.sk === 'HOST' }));
  },
  async remove(room, members) {
    const keys = members.flatMap((m) => [{ pk: `ROOM#${room}`, sk: m.host ? 'HOST' : `GUEST#${m.id}` }, { pk: `CONN#${m.id}`, sk: 'META' }]);
    if (keys.length) await db.send(new BatchWriteCommand({ RequestItems: { [TableName]: keys.map((Key) => ({ DeleteRequest: { Key } })) } }));
  },
};

const relay = createRelay(dynamo);
let api: ApiGatewayManagementApiClient | undefined;

interface SocketEvent { requestContext: { routeKey: string; connectionId: string; domainName: string; stage: string }; body?: string }

export async function handler({ requestContext: { routeKey, connectionId, domainName, stage }, body }: SocketEvent) {
  api ??= new ApiGatewayManagementApiClient({ endpoint: `https://${domainName}/${stage}` });
  const post: Post = async (ConnectionId, Data) => {
    try {
      await api!.send(new PostToConnectionCommand({ ConnectionId, Data }));
      return true;
    } catch (error) {
      if ((error as Error).name === 'GoneException') return false;
      console.warn('Could not deliver', error);
      return true; // a hiccup, not a departure
    }
  };
  if (routeKey === '$disconnect') await relay.leave(connectionId, post);
  else if (routeKey === '$default') await relay.receive(connectionId, body ?? '', post);
  return { statusCode: 200 };
}
