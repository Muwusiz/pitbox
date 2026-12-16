/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';

import type { Db } from '../data/db';
import { migrate } from '../data/migrate';
import { addPhoto } from '../data/photos';
import { createCar, listCars, resetRepoDeps, setRepoDeps, setValue } from '../data/repo';
import { startSharing, buildBase } from '../data/shared-garage';
import { countPendingChanges, getSharedGarage } from '../data/sync';
import { openTestDb } from '../data/test-db';
import { SyncClient, type Socket, type SyncStatus } from './client';
import { garageFooter, statusText } from './text';
import { CLOSE, type ClientMessage, type ServerMessage, type WireChange } from './protocol';

class FakeSocket implements Socket {
  onopen: Socket['onopen'] = null;
  onmessage: Socket['onmessage'] = null;
  onclose: Socket['onclose'] = null;
  onerror: Socket['onerror'] = null;
  sent: string[] = [];
  open = true;

  send(text: string): void {
    this.sent.push(text);
  }

  close(): void {
    this.open = false;
  }

  say(message: ServerMessage | 'pong'): void {
    this.onmessage?.({ data: message === 'pong' ? message : JSON.stringify(message) });
  }

  messages(): ClientMessage[] {
    return this.sent.filter((text) => text !== 'ping').map((text) => JSON.parse(text));
  }

  pushes(): WireChange[][] {
    return this.messages().flatMap((message) => (message.type === 'push' ? [message.changes] : []));
  }

  welcome(photos: string[] = []): void {
    this.onopen?.();
    this.say({ type: 'welcome', now: Date.now(), latest: 0, people: [], photos, backup: null });
  }
}

let db: Db;
let carId: string;
let sockets: FakeSocket[];
let status: SyncStatus;
let ended: string[];
let garageGone: boolean;
let checks: number;
let files: Set<string>;
let uploads: string[];
let client: SyncClient;
let seq: number;

const socket = () => sockets[sockets.length - 1];
const flush = async () => {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
  }
};

function number(changes: WireChange[]): ServerMessage {
  return { type: 'changes', changes: changes.map((change) => ({ seq: (seq += 1), change })) };
}

beforeEach(() => {
  jest.useFakeTimers();
  setRepoDeps({ uuid: () => randomUUID() });
  db = openTestDb();
  migrate(db);
  carId = createCar(db, 'Kraton').id;
  startSharing(
    db,
    { garage_id: 'g', member_id: 'm', member_name: 'Ann', role: 'owner' },
    buildBase(db)
  );
  sockets = [];
  ended = [];
  garageGone = false;
  checks = 0;
  uploads = [];
  files = new Set();
  seq = 0;
  client = new SyncClient({
    db,
    memberKey: 'key',
    openSocket: () => {
      sockets.push(new FakeSocket());

      return socket();
    },
    hasEnded: async () => {
      checks += 1;

      return garageGone;
    },
    files: {
      has: (path) => files.has(path),
      upload: async (id) => {
        if (id === 'bad') {
          throw new Error('no');
        }

        uploads.push(id);
      },
      download: async (_id, path) => {
        files.add(path);
      },
      remove: (path) => files.delete(path),
    },
    mutate: (fn) => fn(db),
    onStatus: (next) => {
      status = next;
    },
    onEnded: (why) => ended.push(why),
  });
});

afterEach(() => {
  client.setActive(false);
  resetRepoDeps();
  jest.useRealTimers();
});

it('says hello with the last number it saw, then sends what is waiting', () => {
  setValue(db, carId, 'pinion', '22');
  client.setActive(true);
  expect(status).toMatchObject({ connection: 'connecting', waiting: 1 });
  socket().welcome();
  expect(socket().messages()[0]).toEqual({ type: 'hello', member: 'm', key: 'key', after: 0 });
  expect(socket().pushes()).toMatchObject([[{ new_value: '22' }]]);
  socket().say(number(socket().pushes()[0]));
  expect(status).toMatchObject({ connection: 'online', waiting: 0 });
  expect(getSharedGarage(db)?.last_seq).toBe(1);
});

it('sends one batch at a time and picks up edits made meanwhile', () => {
  for (let i = 0; i < 130; i += 1) {
    setValue(db, carId, 'pinion', String(i));
  }

  client.setActive(true);
  socket().welcome();
  setValue(db, carId, 'spur', '50');
  client.changed();
  expect(socket().pushes().map((batch) => batch.length)).toEqual([100]);
  socket().say(number(socket().pushes()[0]));
  expect(socket().pushes().map((batch) => batch.length)).toEqual([100, 31]);
});

it('reconnects after a drop and sends unconfirmed changes again', () => {
  setValue(db, carId, 'pinion', '22');
  client.setActive(true);
  socket().welcome();
  socket().onclose?.({ code: 1006 });
  expect(status.connection).toBe('offline');
  expect(countPendingChanges(db)).toBe(1);
  jest.advanceTimersByTime(1000);
  expect(sockets).toHaveLength(2);
  socket().welcome();
  expect(socket().pushes()).toHaveLength(1);
});

it('waits longer between tries while the server is out of reach', () => {
  client.setActive(true);

  for (let i = 0; i < 8; i += 1) {
    socket().onclose?.({ code: 1006 });
    jest.advanceTimersByTime(Math.min(30_000, 1000 * 2 ** i));
  }

  expect(sockets.length).toBe(9);
  socket().onclose?.({ code: 1006 });
  jest.advanceTimersByTime(29_000);
  expect(sockets.length).toBe(9);
});

it('notices a dead connection', () => {
  client.setActive(true);
  socket().welcome();
  jest.advanceTimersByTime(25_000);
  expect(socket().sent).toContain('ping');
  socket().say('pong');
  jest.advanceTimersByTime(34_000);
  expect(sockets).toHaveLength(1);
  jest.advanceTimersByTime(3_000);
  expect(sockets).toHaveLength(2);
});

it('stops in the background and starts again at once', () => {
  client.setActive(true);
  socket().welcome();
  client.setActive(false);
  expect(socket().open).toBe(false);
  jest.advanceTimersByTime(120_000);
  expect(sockets).toHaveLength(1);
  client.setActive(true);
  expect(sockets).toHaveLength(2);
});

it.each([
  [CLOSE.notMember, 'removed'],
  [CLOSE.ended, 'stopped'],
])('keeps the cars when the server closes with %i', (code, why) => {
  client.setActive(true);
  socket().welcome();
  socket().onclose?.({ code });
  expect(ended).toEqual([why]);
  expect(getSharedGarage(db)).toBeUndefined();
  expect(listCars(db)).toHaveLength(1);
  jest.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(1);
});

it('finds out on connecting that sharing stopped while it was away', async () => {
  garageGone = true;
  client.setActive(true);
  socket().onclose?.({ code: 1006 });
  await flush();
  expect(ended).toEqual(['stopped']);
  expect(getSharedGarage(db)).toBeUndefined();
  expect(listCars(db)).toHaveLength(1);
  jest.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(1);
});

it('stays in the garage and keeps trying when it is only offline', async () => {
  client.setActive(true);
  socket().onclose?.({ code: 1006 });
  await flush();
  expect(checks).toBe(1);
  expect(ended).toEqual([]);
  expect(getSharedGarage(db)).toBeDefined();
  jest.advanceTimersByTime(1000);
  expect(sockets).toHaveLength(2);
  // One that opened and then dropped isn't a garage that's gone.
  socket().welcome();
  socket().onclose?.({ code: 1006 });
  expect(checks).toBe(1);
});

it('ignores a late answer after leaving or going to the background', async () => {
  garageGone = true;
  client.setActive(true);
  socket().onclose?.({ code: 1006 });
  client.setActive(false);
  await flush();
  expect(ended).toEqual([]);
});

it('gives up instead of looping when the server refuses its messages', () => {
  client.setActive(true);
  socket().welcome();
  socket().onclose?.({ code: CLOSE.badMessage });
  jest.advanceTimersByTime(60_000);
  expect(status.connection).toBe('refused');
  expect(sockets).toHaveLength(1);
});

it('sends the photos the server is missing and fetches the ones this phone is missing', async () => {
  const mine = addPhoto(db, carId, 'photos/mine.jpg');
  const theirs = addPhoto(db, carId, 'photos/theirs.jpg');

  files.add('photos/mine.jpg');
  client.setActive(true);
  socket().welcome([theirs.id]);
  await flush();
  expect(uploads).toEqual([mine.id]);
  expect(files.has('photos/theirs.jpg')).toBe(true);
  expect(status.photos).toBe(0);
});

it('skips a photo that fails and tries it again after reconnecting', async () => {
  addPhoto(db, carId, 'photos/one.jpg');
  db.run("UPDATE photos SET id = 'bad'");
  const two = addPhoto(db, carId, 'photos/two.jpg');

  files.add('photos/one.jpg').add('photos/two.jpg');
  client.setActive(true);
  socket().welcome();
  await flush();
  expect(uploads).toEqual([two.id]);
  db.run("UPDATE photos SET id = 'good' WHERE id = 'bad'");
  socket().onclose?.({ code: 1006 });
  jest.advanceTimersByTime(1000);
  socket().welcome([two.id]);
  await flush();
  expect(uploads).toEqual([two.id, 'good']);
});

it('counts a photo that fails and keeps trying it on the same connection', async () => {
  addPhoto(db, carId, 'photos/one.jpg');
  db.run("UPDATE photos SET id = 'bad'");
  files.add('photos/one.jpg');
  client.setActive(true);
  socket().welcome();
  socket().say(number(socket().pushes()[0]));
  await flush();
  expect(status).toMatchObject({ connection: 'online', waiting: 0, photos: 1, failedPhotos: 1 });
  expect(statusText(status)).toBe('1 photo not synced');
  expect(garageFooter(status, true)).toContain('keeps trying');

  const wait = async (ms: number) => {
    for (let passed = 0; passed < ms; passed += 5_000) {
      jest.advanceTimersByTime(5_000);
      socket().say('pong');
    }

    await flush();
  };

  await wait(30_000);
  expect(status.failedPhotos).toBe(1);
  db.run("UPDATE photos SET id = 'good'");
  await wait(55_000);
  expect(uploads).toEqual([]);
  await wait(5_000);
  expect(uploads).toEqual(['good']);
  expect(statusText(status)).toBe('Up to date');
  expect(sockets).toHaveLength(1);
});
