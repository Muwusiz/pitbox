/** Checks reports on a server running on this PC: node test/reports.mjs http://127.0.0.1:8787 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [, , base] = process.argv;

// It fills the day's limit, which would keep real people from sending.
assert.match(base, /^http:\/\/127\.0\.0\.1:/, 'Only for a server on this PC');

const setupCode = /^SETUP_CODE="?([^"\r\n]+)/m.exec(
  readFileSync(new URL('../.dev.vars', import.meta.url), 'utf8')
)[1];
const code = { 'X-Setup-Code': setupCode };

async function call(method, path, { body, headers } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return { status: response.status, body: await response.json() };
}

const report = (more = {}) => ({
  id: randomUUID(),
  kind: 'problem',
  text: 'The speed is wrong. Ünïcode too.',
  app: '0.2.9 (12)',
  system: 'iOS 26.1',
  ...more,
});

const first = report();

assert.equal((await call('POST', '/reports', { body: first })).status, 200);
assert.equal((await call('POST', '/reports', { body: first })).status, 200);

for (const bad of [
  {},
  report({ id: 'x' }),
  report({ kind: 'other' }),
  report({ text: '   ' }),
  report({ text: 'x'.repeat(4001) }),
  report({ app: 'x'.repeat(41) }),
]) {
  assert.equal((await call('POST', '/reports', { body: bad })).status, 400);
}

console.log('ok  a report is kept once, and only when it looks like one');

assert.equal((await call('GET', '/reports')).status, 403);
assert.equal((await call('GET', '/reports', { headers: { 'X-Setup-Code': 'nope' } })).status, 403);
assert.equal((await call('POST', '/reports/read', { body: { through: 99 } })).status, 403);

const { reports } = (await call('GET', '/reports', { headers: code })).body;

assert.equal(reports.length, 1);
assert.equal(reports[0].text, first.text);
console.log('ok  reading needs the setup code');

await call('POST', '/reports', { body: report({ kind: 'idea', text: 'Second' }) });
await call('POST', '/reports/read', { headers: code, body: { through: reports[0].number } });
assert.deepEqual(
  (await call('GET', '/reports', { headers: code })).body.reports.map((item) => item.text),
  ['Second']
);
assert.equal((await call('GET', '/reports?all', { headers: code })).body.reports.length, 2);
console.log('ok  read ones are left out');

for (let count = 2; count < 20; count++) {
  assert.equal((await call('POST', '/reports', { body: report() })).status, 200);
}

assert.equal((await call('POST', '/reports', { body: report() })).body.error, 'too-many-reports');
console.log('ok  one sender has a limit a day');
