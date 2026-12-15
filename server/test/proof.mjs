/**
 * Checks a running sync server: node server/test/proof.mjs ws://127.0.0.1:8787
 * Reads the key from server/.dev.vars and uses a new garage every run.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const base = process.argv[2];
const key = /^PROOF_KEY="?([^"\r\n]+)/m.exec(
  readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8')
)[1];
const garage = `test-${randomUUID()}`;

async function open() {
  const socket = new WebSocket(`${base}/garage/${garage}`);
  const queue = [];
  const waiting = [];
  const closed = new Promise((resolve) => (socket.onclose = (event) => resolve(event.code)));

  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const next = waiting.shift();

    if (next) {
      next(message);
    } else {
      queue.push(message);
    }
  };
  await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)));

  return {
    closed,
    queue,
    close: () => socket.close(),
    send: (message) => socket.send(typeof message === 'string' ? message : JSON.stringify(message)),
    next: () =>
      queue.length > 0
        ? Promise.resolve(queue.shift())
        : new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('No message in 10 s')), 10_000);
            waiting.push((message) => (clearTimeout(timer), resolve(message)));
          }),
  };
}

async function join(after = 0) {
  const phone = await open();
  phone.send({ type: 'hello', key, after });
  const welcome = await phone.next();
  assert.equal(welcome.type, 'welcome');
  return { ...phone, welcome };
}

const wrong = await open();
wrong.send({ type: 'hello', key: 'wrong', after: 0 });
assert.equal(await wrong.closed, 4001);

const silent = await open();
silent.send({ type: 'change', id: randomUUID(), body: 'x' });
assert.equal(await silent.closed, 4001);

const garbage = await open();
garbage.send('not json');
assert.equal(await garbage.closed, 4000);
console.log('ok  wrong key, no hello and bad messages are refused');

const a = await join();
const b = await join();
const lurker = await open();
assert.deepEqual(a.welcome.changes, []);

const first = { type: 'change', id: randomUUID(), body: 'pinion 24' };
a.send(first);
assert.deepEqual(await a.next(), { type: 'saved', id: first.id, seq: 1 });
assert.deepEqual(await b.next(), { ...first, seq: 1 });
console.log('ok  a change is saved and reaches the other phone');

a.send(first);
assert.deepEqual(await a.next(), { type: 'saved', id: first.id, seq: 1 });
b.close();
await b.closed;

const second = { type: 'change', id: randomUUID(), body: 'spur 46' };
a.send(second);
assert.equal((await a.next()).seq, 2);
assert.equal(b.queue.length, 0);
console.log('ok  sending a change twice stores and sends it once');

const back = await join(1);
assert.deepEqual(back.welcome.changes, [{ seq: 2, id: second.id, body: second.body }]);
assert.equal(lurker.queue.length, 0);
console.log('ok  a phone that was away gets only what it missed; strangers get nothing');

const times = [];
for (let i = 0; i < 20; i++) {
  const start = performance.now();
  a.send({ type: 'change', id: randomUUID(), body: `timing ${i}` });
  await back.next();
  times.push(performance.now() - start);
  await a.next();
}
times.sort((x, y) => x - y);
console.log(`ok  one way: median ${times[10].toFixed(0)} ms, slowest ${times[19].toFixed(0)} ms`);
for (const phone of [a, back, lurker]) phone.close();
