/**
 * The Pitbox sync server. One Durable Object per garage keeps the garage's
 * change log, gives every change a number and sends it to the connected phones.
 *
 * This is the S0 proof from planning/SHARED-GARAGE.md: one shared key instead
 * of a key per phone, and changes are opaque text.
 */
import { DurableObject } from 'cloudflare:workers';

const GARAGE_PATH = /^\/garage\/([A-Za-z0-9-]{1,64})$/;
const MAX_MESSAGE_LENGTH = 64 * 1024;
/** Close codes 4000-4999 are free for apps to use. */
const CLOSE_BAD_MESSAGE = 4000;
const CLOSE_BAD_KEY = 4001;

type ClientMessage =
  | { type: 'hello'; key: string; after: number }
  | { type: 'change'; id: string; body: string };

export default {
  async fetch(request, env): Promise<Response> {
    const match = GARAGE_PATH.exec(new URL(request.url).pathname);

    if (!match) {
      return new Response('Not found', { status: 404 });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected a WebSocket', { status: 426 });
    }

    return env.GARAGE.getByName(match[1]).fetch(request);
  },
} satisfies ExportedHandler<Env>;

export class Garage extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS changes (
        seq  INTEGER PRIMARY KEY AUTOINCREMENT,
        id   TEXT NOT NULL UNIQUE,
        body TEXT NOT NULL
      )
    `);
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();

    // Accepting through ctx lets the object sleep while phones stay connected.
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ member: false });

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const message = parseMessage(raw);

    if (message === null) {
      socket.close(CLOSE_BAD_MESSAGE, 'Bad message');
      return;
    }

    if (message.type === 'hello') {
      if (!(await sameKey(message.key, this.env.PROOF_KEY))) {
        socket.close(CLOSE_BAD_KEY, 'Bad key');
        return;
      }

      // No await between reading the log and joining, so no change is missed.
      const missed = this.ctx.storage.sql
        .exec<{ seq: number; id: string; body: string }>(
          'SELECT seq, id, body FROM changes WHERE seq > ? ORDER BY seq',
          message.after
        )
        .toArray();

      socket.serializeAttachment({ member: true });
      socket.send(JSON.stringify({ type: 'welcome', changes: missed }));
      return;
    }

    if (!isMember(socket)) {
      socket.close(CLOSE_BAD_KEY, 'Say hello first');
      return;
    }

    const { sql } = this.ctx.storage;
    const known = sql
      .exec<{ seq: number }>('SELECT seq FROM changes WHERE id = ?', message.id)
      .toArray()[0];

    if (known) {
      // Sent again after a dropped connection: confirm it, but don't repeat it.
      socket.send(JSON.stringify({ type: 'saved', id: message.id, seq: known.seq }));
      return;
    }

    const { seq } = sql
      .exec<{ seq: number }>(
        'INSERT INTO changes (id, body) VALUES (?, ?) RETURNING seq',
        message.id,
        message.body
      )
      .one();

    socket.send(JSON.stringify({ type: 'saved', id: message.id, seq }));

    const update = JSON.stringify({ type: 'change', seq, id: message.id, body: message.body });

    for (const other of this.ctx.getWebSockets()) {
      if (other !== socket && isMember(other)) {
        other.send(update);
      }
    }
  }
}

function isMember(socket: WebSocket): boolean {
  return (socket.deserializeAttachment() as { member?: boolean } | null)?.member === true;
}

function parseMessage(raw: string | ArrayBuffer): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > MAX_MESSAGE_LENGTH) {
    return null;
  }

  let value: unknown;

  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }

  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const { type, key, after, id, body } = value as Record<string, unknown>;

  if (type === 'hello' && typeof key === 'string' && Number.isSafeInteger(after)) {
    return { type, key, after: after as number };
  }

  if (type === 'change' && typeof id === 'string' && id !== '' && typeof body === 'string') {
    return { type, id, body };
  }

  return null;
}

/** Compare hashes in constant time, so timing gives nothing away about the key. */
async function sameKey(given: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(given)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);

  return crypto.subtle.timingSafeEqual(a, b);
}
