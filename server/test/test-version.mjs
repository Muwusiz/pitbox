/** Checks who can use test versions. run-local.sh starts a server whose DEV_GARAGE is this one. */
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [, , base, devGarage, uploadKey] = process.argv;
const setupCode = /^SETUP_CODE="?([^"\r\n]+)/m.exec(
  readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8')
)[1];
const newMember = (name) => ({ id: randomUUID(), name, key: randomBytes(32).toString('base64url') });
const auth = (member) => ({ Authorization: `Bearer ${member.id}.${member.key}` });
const upload = { Authorization: `Bearer ${uploadKey}` };
const hashOf = (bytes) => createHash('sha256').update(bytes).digest('base64url');

async function call(method, path, { body, headers } = {}) {
  const raw = body instanceof Uint8Array;
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, bytes: Buffer.from(await response.arrayBuffer()) };
}
const json = (result) => JSON.parse(result.bytes.toString());
const start = (id, member) =>
  call('POST', `/garage/${id}`, { headers: { 'X-Setup-Code': setupCode }, body: { member, base: {} } });

// Two garages: the one allowed, and any other
const ann = newMember('Ann');
const eve = newMember('Eve');
const otherGarage = randomUUID();
assert.equal((await start(devGarage, ann)).status, 201);
assert.equal((await start(otherGarage, eve)).status, 201);
const passFor = (garage, member) => call('POST', `/garage/${garage}/test-pass`, { headers: auth(member) });
const given = await passFor(devGarage, ann);
assert.equal(given.status, 200);
const { pass } = json(given);
assert.equal(json(await passFor(devGarage, ann)).pass, pass);
assert.equal((await passFor(otherGarage, eve)).status, 404);
assert.equal((await passFor(devGarage, eve)).status, 401);
console.log('ok  only people in the dev garage get a pass, and always the same one');

// Publishing
const app = randomBytes(2_500_000);
const icon = randomBytes(900);
const files = [hashOf(app), hashOf(icon)];
const manifest = JSON.stringify({ id: randomUUID(), runtimeVersion: '9.9.9' });
const version = { files, manifest, signature: 'sig="test"', runtime: '9.9.9' };
for (const headers of [undefined, auth(ann), { Authorization: 'Bearer ' }, { 'Pitbox-Test-Pass': pass }]) {
  assert.equal((await call('PUT', `/test-version/files/${files[0]}`, { headers, body: app })).status, 404);
  assert.equal((await call('POST', '/test-version', { headers, body: version })).status, 404);
}
assert.deepEqual(json(await call('POST', '/test-version/missing', { headers: upload, body: { files } })).missing, files);
assert.equal((await call('PUT', `/test-version/files/${files[1]}`, { headers: upload, body: app })).status, 400);
assert.equal((await call('PUT', `/test-version/files/${files[0]}`, { headers: upload, body: app })).status, 200);
assert.equal((await call('POST', '/test-version', { headers: upload, body: version })).status, 400);
assert.equal((await call('PUT', `/test-version/files/${files[1]}`, { headers: upload, body: icon })).status, 200);
assert.equal((await call('POST', '/test-version', { headers: upload, body: version })).status, 200);
console.log('ok  only the upload key publishes, and only a complete version');

// Getting it
const get = (path, sent, runtime = '9.9.9') =>
  call('GET', path, { headers: { 'Pitbox-Test-Pass': sent, 'Expo-Runtime-Version': runtime } });
const got = await get('/test-version', pass);
assert.equal(got.bytes.toString(), manifest);
assert.equal(got.headers.get('expo-signature'), 'sig="test"');
assert.equal(got.headers.get('expo-protocol-version'), '1');
assert.deepEqual((await get(`/test-version/files/${files[0]}`, pass)).bytes, app);
assert.equal((await get('/test-version', pass, '1.0.0')).status, 204);
const [garagePart, memberPart, secret] = pass.split('.');
for (const wrong of [
  'none',
  '',
  `${garagePart}.${memberPart}.${'0'.repeat(64)}`,
  `${otherGarage}.${memberPart}.${secret}`,
  `${garagePart}.${eve.id}.${secret}`,
]) {
  assert.equal((await get('/test-version', wrong)).status, 404);
  assert.equal((await get(`/test-version/files/${files[0]}`, wrong)).status, 404);
}
console.log('ok  a pass gets the version for its release, and nothing else does');

// A newer one replaces it
const next = { ...version, files: [files[1]], manifest: '{"id":"next"}' };
assert.equal((await call('POST', '/test-version', { headers: upload, body: next })).status, 200);
assert.equal((await get('/test-version', pass)).bytes.toString(), next.manifest);
assert.equal((await get(`/test-version/files/${files[0]}`, pass)).status, 404);

// Removed people lose it
const invite = json(await call('POST', `/garage/${devGarage}/invites`, { headers: auth(ann) })).code;
const bob = newMember('Bob');
assert.equal((await call('POST', `/garage/${devGarage}/join`, { body: { member: bob, invite } })).status, 200);
const bobsPass = json(await passFor(devGarage, bob)).pass;
assert.notEqual(bobsPass, pass);
assert.equal((await get('/test-version', bobsPass)).status, 200);
assert.equal((await call('DELETE', `/garage/${devGarage}/people/${bob.id}`, { headers: auth(ann) })).status, 200);
assert.equal((await get('/test-version', bobsPass)).status, 404);
assert.equal((await call('DELETE', `/garage/${devGarage}`, { headers: auth(ann) })).status, 200);
assert.equal((await call('DELETE', `/garage/${otherGarage}`, { headers: auth(eve) })).status, 200);
assert.equal((await get('/test-version', pass)).status, 404);
console.log('ok  a newer version replaces the last, and passes end with the membership');
