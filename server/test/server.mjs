/**
 * Checks a running sync server: npm test -- http://127.0.0.1:8787
 *
 * Reads SETUP_CODE from .dev.vars and deletes the garage it made when it's done.
 * With a second address (test/fake-github.mjs) it also checks backups.
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [, , base, github] = process.argv;
const setupCode = /^SETUP_CODE="?([^"\r\n]+)/m.exec(
  readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8')
)[1];
const garage = randomUUID();
const garageData = { tables: { note: 'é'.repeat(700_000) } };

const newMember = (name) => ({ id: randomUUID(), name, key: randomBytes(32).toString('base64url') });
const auth = (member) => ({ Authorization: `Bearer ${member.id}.${member.key}` });

async function call(method, action, { body, headers, path = `/garage/${garage}${action}` } = {}) {
  const raw = body instanceof Uint8Array;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  const bytes = Buffer.from(await response.arrayBuffer());
  const json = response.headers.get('Content-Type')?.includes('json');
  return { status: response.status, body: json ? JSON.parse(bytes.toString()) : bytes };
}

async function open() {
  const socket = new WebSocket(`${base.replace('http', 'ws')}/garage/${garage}`);
  const queue = [];
  const waiting = [];
  const closed = new Promise((resolve) => (socket.onclose = (event) => resolve(event.code)));
  socket.onmessage = ({ data }) => {
    const message = data === 'pong' ? data : JSON.parse(data);
    const next = waiting.shift();
    if (next) next(message);
    else queue.push(message);
  };
  await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)));
  return {
    closed,
    queue,
    close: () => socket.close(),
    send: (message) => socket.send(typeof message === 'string' ? message : JSON.stringify(message)),
    async next(type) {
      for (;;) {
        const message =
          queue.shift() ??
          (await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error(`No ${type} in 10 s`)), 10_000);
            waiting.push((value) => (clearTimeout(timer), resolve(value)));
          }));
        if (message === type || message.type === type) return message;
      }
    },
  };
}

async function connect(member, after = 0) {
  const phone = await open();
  phone.send({ type: 'hello', member: member.id, key: member.key, after });
  return { ...phone, welcome: await phone.next('welcome') };
}

const listed = async () =>
  (await call('GET', '', { path: '/garages', headers: { 'X-Setup-Code': setupCode } })).body.garages.find(
    (item) => item.id === garage
  );

const change = (more = {}) => ({
  id: randomUUID(),
  car_id: 'car',
  kind: 'edit',
  target: 'value',
  target_id: 'car',
  field_key: 'pinion',
  old_value: null,
  new_value: '22',
  undoes_id: null,
  changed_at: new Date(Date.now() - 1000).toISOString(),
  author: 'someone else',
  detail: null,
  ...more,
});

const owner = newMember('Ann');
const bob = newMember('Bob');

// Starting a garage
assert.equal((await call('POST', '', { body: {} })).status, 403);
assert.equal((await call('POST', '', { headers: { 'X-Setup-Code': 'wrong' }, body: {} })).status, 403);
for (const spelling of ['/', '//', '//join']) {
  const sneaky = await call('POST', spelling, { body: { member: bob, base: {} } });
  assert.equal(sneaky.body.error, 'setup-code');
}
assert.equal((await call('GET', '', { path: '/garages' })).status, 403);
assert.equal(await listed(), undefined);
assert.equal((await call('GET', '/photos/x', { headers: auth(owner) })).status, 404);
const start = { headers: { 'X-Setup-Code': setupCode }, body: { member: owner, base: garageData } };
assert.equal((await call('POST', '', start)).status, 201);
assert.equal((await call('POST', '', start)).status, 200);
assert.equal(
  (await call('POST', '', { ...start, body: { member: bob, base: {} } })).status,
  409
);
console.log('ok  a garage needs the setup code, and is only made once');

// Inviting and joining
const invite = (await call('POST', '/invites', { headers: auth(owner) })).body.code;
assert.equal((await call('POST', '/invites')).status, 401);
assert.equal((await call('POST', '/join', { body: { member: bob, invite: 'nope' } })).status, 403);
const joined = await call('POST', '/join', { body: { member: bob, invite } });
assert.deepEqual(joined.body, { base: garageData, changes: [] });
assert.equal((await call('POST', '/join', { body: { member: bob, invite } })).status, 200);
const cat = newMember('Cat');
assert.equal(
  (await call('POST', '/join', { body: { member: cat, invite } })).body.error,
  'invite-used'
);
const race = (await call('POST', '/invites', { headers: auth(owner) })).body.code;
const racers = [newMember('One'), newMember('Two')];
const results = await Promise.all(
  racers.map((member) => call('POST', '/join', { body: { member, invite: race } }))
);
assert.deepEqual(results.map((result) => result.status).sort(), [200, 403]);
const fromBob = (await call('POST', '/invites', { headers: auth(bob) })).body.code;
const dee = newMember('Dee');
assert.equal((await call('POST', '/join', { body: { member: dee, invite: fromBob } })).status, 200);
const spare = (await call('POST', '/invites', { headers: auth(dee) })).body.code;
assert.equal((await call('DELETE', `/people/${dee.id}`, { headers: auth(owner) })).status, 200);
assert.equal(
  (await call('POST', '/join', { body: { member: newMember('Dee'), invite: spare } })).body.error,
  'invite-unknown'
);
console.log('ok  anyone can invite, an invite works once, and removing someone cancels theirs');

// Live changes
const silent = await open();
silent.send({ type: 'push', changes: [change()] });
assert.equal(await silent.closed, 4001);
const wrong = await open();
wrong.send({ type: 'hello', member: bob.id, key: owner.key, after: 0 });
assert.equal(await wrong.closed, 4001);
const garbage = await connect(bob);
garbage.send({ type: 'push', changes: [change({ changed_at: 'yesterday' })] });
assert.equal(await garbage.closed, 4000);
console.log('ok  strangers and bad messages are refused');

const a = await connect(owner);
const b = await connect(bob);
const lurker = await open();
assert.deepEqual(
  a.welcome.people.map((person) => [person.name, person.role]).slice(0, 2),
  [['Ann', 'owner'], ['Bob', 'member']]
);
a.send('ping');
await a.next('pong');
const first = change();
a.send({ type: 'push', changes: [first] });
const expected = { type: 'changes', changes: [{ seq: 1, change: { ...first, author: 'Ann' } }] };
assert.deepEqual(await a.next('changes'), expected);
assert.deepEqual(await b.next('changes'), expected);
a.send({ type: 'push', changes: [first] });
assert.deepEqual(await a.next('changes'), expected);
b.close();
await b.closed;

const ahead = new Date(Date.now() + 86_400_000).toISOString();
const early = [change({ changed_at: ahead }), change({ changed_at: ahead })];
a.send({ type: 'push', changes: early });
const fixed = (await a.next('changes')).changes.map((item) => item.change.changed_at);
assert.ok(fixed[0] < fixed[1] && Date.parse(fixed[1]) < Date.now() + 60_000);
console.log('ok  changes are saved once, signed, and never in the future');

const back = await connect(bob, 1);
assert.equal(back.welcome.latest, 3);
assert.deepEqual(
  (await back.next('changes')).changes.map((item) => item.change.id),
  early.map((item) => item.id)
);
assert.equal(lurker.queue.length, 0);
console.log('ok  a phone that was away gets only what it missed');

// Photos
const picture = randomBytes(2_500_000);
assert.equal((await call('PUT', '/photos/p1', { body: picture })).status, 401);
assert.equal((await call('PUT', '/photos/p1', { headers: auth(bob), body: picture })).status, 201);
assert.equal((await a.next('photo')).id, 'p1');
assert.ok(picture.equals((await call('GET', '/photos/p1', { headers: auth(owner) })).body));
assert.equal((await call('GET', '/photos/p1')).status, 401);
assert.equal(
  (await call('PUT', '/photos/p2', { headers: auth(bob), body: randomBytes(10_000_001) })).body.error,
  'photo-size'
);
const purge = change({ kind: 'purge', target: 'photo', target_id: 'p1', field_key: null });
back.send({ type: 'push', changes: [purge] });
assert.equal(await back.closed, 4000);
console.log('ok  a photo arrives unchanged, and only the owner can remove it for good');

if (github) {
  const files = async () => (await fetch(`${github}/files`)).json();
  const backup = () => call('POST', '/backup', { headers: auth(owner) });

  assert.equal(a.welcome.backup.at, null);
  assert.equal((await call('POST', '/backup', { headers: auth(bob) })).status, 403);
  assert.ok((await backup()).body.at);
  const one = await files();
  const read = (name) => Buffer.from(one.files[`${garage}/${name}`], 'base64');
  assert.deepEqual(JSON.parse(read('base.json')), garageData);
  assert.equal(read('changes.jsonl').toString().trim().split('\n').length, 3);
  assert.ok(picture.equals(read('photos/p1.jpg')));
  assert.equal(one.commits.length, 2);
  await backup();
  assert.equal((await files()).commits.length, 2);

  for (let i = 0; i < 40; i += 1) {
    await call('PUT', `/photos/many${i}`, { headers: auth(owner), body: randomBytes(1000) });
  }
  await backup();
  const count = async () =>
    Object.keys((await files()).files).filter((name) => name.includes('photos/many')).length;
  assert.equal(await count(), 34 + 1);
  await backup();
  assert.equal(await count(), 40);

  await fetch(`${github}/break`);
  assert.equal((await backup()).status, 502);
  const late = await connect(owner, 3);
  assert.equal(late.welcome.backup.failed, true);
  late.close();
  await fetch(`${github}/break`);
  assert.equal((await backup()).body.failed, false);
  console.log('ok  backups hold everything, skip what is there, and report failures');
}

a.send({ type: 'push', changes: [purge] });
await a.next('changes');
assert.equal((await call('GET', '/photos/p1', { headers: auth(owner) })).status, 404);

// Speed
const reader = await connect(bob, 4);
const times = [];
for (let i = 0; i < 20; i += 1) {
  const began = performance.now();
  a.send({ type: 'push', changes: [change({ new_value: String(i) })] });
  await reader.next('changes');
  times.push(performance.now() - began);
}
times.sort((x, y) => x - y);
console.log(`ok  one way: median ${times[10].toFixed(0)} ms, slowest ${times[19].toFixed(0)} ms`);

// Recovering
const lostPhone = await connect(owner, 24);
const owner2 = newMember('Ann');
const recover = (headers, member = owner2, spelling = '/owner') =>
  call('POST', spelling, { headers, body: { member } });
for (const spelling of ['/owner', '/owner/', '/owner/x']) {
  assert.equal((await recover({}, owner2, spelling)).status, 403);
}
assert.equal((await recover(auth(bob))).status, 403);
const code = { 'X-Setup-Code': setupCode };
assert.equal((await recover(code, bob)).body.error, 'exists');
assert.equal((await recover(code, { ...owner, key: owner2.key })).body.error, 'exists');
assert.deepEqual((await listed()).people.slice(0, 2), ['Ann', 'Bob']);
assert.ok(Date.parse((await listed()).changedAt) > Date.now() - 600_000);
const recovered = await recover(code);
assert.deepEqual(recovered.body.base, garageData);
assert.equal(recovered.body.changes.length, 24);
assert.equal((await recover(code)).status, 200);
assert.equal(await lostPhone.closed, 4001);
assert.equal(await a.closed, 4001);
assert.equal((await call('POST', '/invites', { headers: auth(owner) })).status, 401);
assert.equal((await call('POST', '/invites', { headers: auth(owner2) })).status, 201);
const a2 = await connect(owner2, 24);
assert.equal(a2.welcome.people.filter((person) => person.role === 'owner').length, 1);
const after = change({ new_value: 'recovered' });
a2.send({ type: 'push', changes: [after] });
assert.equal((await reader.next('changes')).changes[0].change.id, after.id);
console.log('ok  the setup code lets an owner back in, and shuts the old phone out');

// The page an invite link opens
const page = await fetch(`${base}/join`);
assert.equal(page.status, 200);
assert.match(page.headers.get('Content-Type'), /^text\/html/);
assert.match(await page.text(), /pitbox:\/\/join\?code=/);

// Recovery codes
const useCode = (body, headers) => call('POST', '', { path: '/recover', headers, body });
assert.equal((await call('POST', '/recovery', { headers: auth(bob) })).body.error, 'owner-only');
const oldCode = (await call('POST', '/recovery', { headers: auth(owner2) })).body.code;
const newCode = (await call('POST', '/recovery', { headers: auth(owner2) })).body.code;
assert.match(newCode, /^([0-9A-HJKMNP-TV-Z]{4}-){4}[0-9A-HJKMNP-TV-Z]{4}$/);
const nameless = { ...newMember(''), name: '' };
for (const wrongCode of [oldCode, '', 'AAAA-AAAA-AAAA-AAAA-AAAA', setupCode]) {
  assert.equal((await useCode({ code: wrongCode, member: nameless })).body.error, 'recovery-code');
}
assert.equal((await useCode({ member: nameless })).status, 400);
const stranger = newMember('Eve');
assert.equal((await useCode({ code: newCode }, auth(stranger))).body.error, 'other-garage');
const byCode = await useCode({ code: newCode.toLowerCase().replaceAll('-', ' '), member: nameless });
assert.equal(byCode.body.garageId, garage);
assert.equal(byCode.body.name, 'Ann');
assert.deepEqual(byCode.body.base, garageData);
assert.equal(byCode.body.changes.length, 25);
assert.equal((await useCode({ code: newCode, member: nameless })).status, 200);
assert.equal(await a2.closed, 4001);
assert.equal((await call('POST', '/invites', { headers: auth(owner2) })).status, 401);
console.log('ok  a recovery code opens its own garage, and a new one replaces it');

// Invited back first, then the code
const again = (await call('POST', '/invites', { headers: auth(bob) })).body.code;
const owner3 = newMember('Ann');
await call('POST', '/join', { body: { member: owner3, invite: again } });
const a3 = await connect(owner3, 25);
assert.equal((await call('POST', '/recovery', { headers: auth(owner3) })).status, 403);
assert.deepEqual((await useCode({ code: newCode }, auth(owner3))).body, { promoted: true });
assert.equal((await useCode({ code: newCode }, auth(owner3))).status, 200);
const { people } = await a3.next('people');
assert.deepEqual(
  people.filter((person) => person.role === 'owner').map((person) => person.id),
  [owner3.id]
);
assert.equal((await call('POST', '/invites', { headers: auth(nameless) })).status, 401);
console.log('ok  someone invited back becomes the owner again with the code');

if (github) {
  const start2 = { 'X-Setup-Code': 'start-key-for-local-tests' };
  const path = `/garage/${randomUUID()}`;
  const zoe = newMember('Zoe');
  const body = { member: zoe, base: {} };
  assert.equal((await call('POST', '', { path, headers: start2, body })).status, 201);
  assert.equal((await call('POST', '', { path: `${path}/owner`, headers: start2, body })).status, 403);
  assert.equal((await call('GET', '', { path: '/garages', headers: start2 })).status, 403);
  assert.equal((await call('DELETE', '', { path, headers: auth(zoe) })).status, 200);
  console.log('ok  the start key starts garages and nothing else');
}

// Removing, leaving and stopping
assert.equal(
  (await call('DELETE', `/people/${owner3.id}`, { headers: auth(bob) })).body.error,
  'owner-only'
);
assert.equal((await call('DELETE', `/people/${bob.id}`, { headers: auth(owner3) })).status, 200);
assert.equal(await reader.closed, 4001);
assert.equal((await call('GET', '/photos/p1', { headers: auth(bob) })).status, 401);
const other = racers[results.findIndex((result) => result.status === 200)];
assert.equal((await call('DELETE', '', { headers: auth(other) })).body.error, 'owner-only');
assert.equal((await call('DELETE', `/people/${other.id}`, { headers: auth(other) })).status, 200);
assert.equal((await call('DELETE', '', { headers: auth(owner3) })).status, 200);
assert.equal(await a3.closed, 4004);
assert.equal((await call('GET', '/photos/p1', { headers: auth(owner3) })).body.error, 'no-garage');
assert.equal(await listed(), undefined);
assert.equal((await useCode({ code: newCode, member: nameless })).body.error, 'recovery-code');
console.log('ok  removed people are cut off at once, and stopping deletes the garage');
lurker.close();
