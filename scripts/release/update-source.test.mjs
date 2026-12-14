import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createSource, updateSource, updateSourceFile } from './update-source.mjs';

const ICON_URL = 'https://example.com/pitbox/icon.png';
const DOWNLOAD_URL = 'https://example.com/pitbox/Pitbox-0.1.0.ipa';
const CLI_PATH = fileURLToPath(new URL('./update-source.mjs', import.meta.url));

function makeTempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pitbox-source-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeIpa(dir, bytes = 1234, name = 'Pitbox-0.1.0.ipa') {
  const path = join(dir, name);
  writeFileSync(path, Buffer.alloc(bytes, 7));
  return path;
}

function addVersion(t, overrides = {}) {
  const dir = makeTempDir(t);
  const sourcePath = join(dir, 'source.json');
  const ipa = writeIpa(
    dir,
    overrides.bytes ?? 1234,
    overrides.ipaName ?? 'Pitbox-0.1.0.ipa',
  );
  const result = updateSourceFile({
    sourcePath,
    iconURL: ICON_URL,
    version: '0.1.0',
    build: '1',
    ipa,
    url: DOWNLOAD_URL,
    minOS: '26.0',
    date: '2026-01-01T00:00:00.000Z',
    ...overrides,
  });
  return { dir, sourcePath, ipa, result };
}

test('creates a new source file when none exists', (t) => {
  const { sourcePath, result } = addVersion(t);
  const written = JSON.parse(readFileSync(sourcePath, 'utf8'));

  assert.equal(written.name, 'Pitbox');
  assert.equal(written.identifier, 'com.muwusiz.pitbox.source');
  assert.equal(written.apps.length, 1);

  const app = written.apps[0];
  assert.equal(app.name, 'Pitbox');
  assert.equal(app.bundleIdentifier, 'com.muwusiz.pitbox');
  assert.equal(app.developerName, 'Muwusiz');
  assert.equal(app.iconURL, ICON_URL);
  assert.deepEqual(app.appPermissions, { entitlements: [], privacy: {} });

  assert.equal(app.versions.length, 1);
  assert.deepEqual(app.versions[0], {
    version: '0.1.0',
    buildVersion: '1',
    date: '2026-01-01T00:00:00.000Z',
    downloadURL: DOWNLOAD_URL,
    size: 1234,
    minOSVersion: '26.0',
    localizedDescription: 'Pitbox 0.1.0',
  });
  assert.equal(result.entry.size, 1234);

  const raw = readFileSync(sourcePath, 'utf8');
  assert.ok(raw.endsWith('\n'), 'source.json ends with a newline');
  assert.ok(raw.includes('\n  "name"'), 'source.json is pretty printed');
});

test('prepends a newer version ahead of the existing one', (t) => {
  const { sourcePath, ipa } = addVersion(t);

  updateSourceFile({
    sourcePath,
    iconURL: ICON_URL,
    version: '0.2.0',
    build: '2',
    ipa,
    url: 'https://example.com/pitbox/Pitbox-0.2.0.ipa',
    minOS: '26.0',
    date: '2026-02-01T00:00:00.000Z',
  });

  const written = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const versions = written.apps[0].versions;

  assert.equal(versions.length, 2);
  assert.equal(versions[0].version, '0.2.0');
  assert.equal(versions[0].buildVersion, '2');
  assert.equal(versions[1].version, '0.1.0');
  assert.equal(versions[1].buildVersion, '1');
});

test('replaces a duplicate version + build instead of duplicating it', (t) => {
  const { sourcePath, ipa } = addVersion(t);

  updateSourceFile({
    sourcePath,
    iconURL: ICON_URL,
    version: '0.1.0',
    build: '1',
    ipa,
    url: 'https://example.com/pitbox/Pitbox-0.1.0-rebuilt.ipa',
    minOS: '26.0',
    date: '2026-03-01T00:00:00.000Z',
    notes: 'Rebuilt release',
  });

  const written = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const versions = written.apps[0].versions;

  assert.equal(versions.length, 1);
  assert.equal(versions[0].version, '0.1.0');
  assert.equal(versions[0].buildVersion, '1');
  assert.equal(versions[0].date, '2026-03-01T00:00:00.000Z');
  assert.equal(
    versions[0].downloadURL,
    'https://example.com/pitbox/Pitbox-0.1.0-rebuilt.ipa',
  );
  assert.equal(versions[0].localizedDescription, 'Rebuilt release');
});

test('computes size from the IPA file on disk', (t) => {
  const { sourcePath, result } = addVersion(t, {
    bytes: 4096,
    ipaName: 'Pitbox-0.3.0.ipa',
    version: '0.3.0',
    build: '3',
  });

  const written = JSON.parse(readFileSync(sourcePath, 'utf8'));
  assert.equal(written.apps[0].versions[0].size, 4096);
  assert.equal(result.entry.size, 4096);
});

test('updateSource is pure and leaves the input source untouched', () => {
  const source = createSource(ICON_URL);
  const entry = {
    version: '1.0.0',
    buildVersion: '10',
    date: '2026-04-01T00:00:00.000Z',
    downloadURL: 'https://example.com/pitbox/Pitbox-1.0.0.ipa',
    size: 10,
    minOSVersion: '26.0',
    localizedDescription: 'Pitbox 1.0.0',
  };

  const updated = updateSource(source, entry);

  assert.equal(source.apps[0].versions.length, 0);
  assert.equal(updated.apps[0].versions.length, 1);
  assert.deepEqual(updated.apps[0].versions[0], entry);
  assert.notEqual(updated, source);
});

test('exits non-zero with a clear message when required arguments are missing', () => {
  const result = spawnSync(process.execPath, [CLI_PATH], { encoding: 'utf8' });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing required argument/i);
  assert.match(result.stderr, /--source/);
  assert.match(result.stderr, /--ipa/);
});
