/**
 * Publishes this code as the test version for the release in app.json:
 *
 *   node scripts/release/publish-test.mjs [--server http://127.0.0.1:8787] [--dry-run]
 *
 * Only phones in the server's DEV_GARAGE can get it (server/src/test-routes.ts).
 * The signing and upload keys stay out of the repo, in PITBOX_KEYS.
 */
import { execFileSync, execSync } from 'node:child_process';
import { createHash, createPublicKey, createSign, randomUUID, X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const keys = process.env.PITBOX_KEYS ?? join(homedir(), 'Documents', 'Pitbox keys', 'test-version');
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const { version, updates } = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;
const server = args.includes('--server')
  ? `${args[args.indexOf('--server') + 1]}/test-version`
  : updates.url;

const stop = (message) => {
  console.error(message);
  process.exit(1);
};

// The installed app only has the native code it was built with. Anything that
// could change that needs a normal release.
const NATIVE = ['app.json', 'package.json', 'package-lock.json'];

if (!args.includes('--skip-native-check')) {
  try {
    execFileSync('git', ['diff', '--quiet', `v${version}`, '--', ...NATIVE], { cwd: root });
  } catch {
    stop(`${NATIVE.join(', ')} changed since v${version}, so this needs a normal release.`);
  }
}

const privateKey = readFileSync(join(keys, 'private-key.pem'), 'utf8');
const certificate = new X509Certificate(
  readFileSync(join(root, updates.codeSigningCertificate), 'utf8')
);

if (!certificate.publicKey.equals(createPublicKey(privateKey))) {
  stop("The signing key doesn't match the certificate in the app.");
}

const out = mkdtempSync(join(tmpdir(), 'pitbox-test-'));

try {
  // --clear: Metro's cache doesn't notice that EXPO_PUBLIC_TEST_VERSION changed.
  execSync(`npx expo export --platform ios --output-dir "${out}" --clear`, {
    cwd: root,
    env: { ...process.env, EXPO_PUBLIC_TEST_VERSION: '1' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });

  const { bundle, assets } = JSON.parse(readFileSync(join(out, 'metadata.json'), 'utf8')).fileMetadata.ios;
  const code = readFileSync(join(out, bundle));

  // The one thing that must never go wrong: opening the real garage.
  if (!code.includes('pitbox-dev.db') || !code.includes('test-data') || code.includes('pitbox.db')) {
    stop("This build doesn't keep its data apart from the real garage. Nothing was published.");
  }

  const files = new Map();
  const add = (bytes, more) => {
    const hash = createHash('sha256').update(bytes).digest('base64url');

    files.set(hash, bytes);

    return { hash, ...more, url: `${server}/files/${hash}` };
  };
  const config = JSON.parse(
    execSync('npx expo config --type public --json', { cwd: root, encoding: 'utf8' })
  );
  const manifest = JSON.stringify({
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    runtimeVersion: version,
    launchAsset: add(code, { key: basename(bundle), contentType: 'application/javascript' }),
    assets: assets.map(({ path, ext }) =>
      add(readFileSync(join(out, path)), {
        // Named by Metro after the same hash that the installed app uses.
        key: basename(path.replaceAll('\\', '/')),
        contentType: 'application/octet-stream',
        fileExtension: `.${ext}`,
      })
    ),
    metadata: {},
    extra: { expoClient: config },
  });
  const signature = createSign('RSA-SHA256').update(manifest, 'utf8').sign(privateKey, 'base64');
  const size = [...files.values()].reduce((sum, bytes) => sum + bytes.length, 0);

  console.log(`Test version for ${version}: ${files.size} files, ${(size / 1e6).toFixed(1)} MB`);

  if (dryRun) {
    console.log('Nothing was published (--dry-run).');
  } else {
    await publish([...files], manifest, `sig="${signature}", keyid="main"`);
    console.log(`Published to ${new URL(server).host}.`);
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}

async function publish(files, manifest, signature) {
  const hashes = files.map(([hash]) => hash);
  const { missing } = await send('POST', '/missing', JSON.stringify({ files: hashes }));

  for (const [hash, bytes] of files) {
    if (missing.includes(hash)) {
      await send('PUT', `/files/${hash}`, bytes);
    }
  }

  await send('POST', '', JSON.stringify({ files: hashes, manifest, signature, runtime: version }));
}

async function send(method, path, body) {
  const key = process.env.PITBOX_UPLOAD_KEY ?? readFileSync(join(keys, 'upload-key.txt'), 'utf8').trim();
  const response = await fetch(`${server}${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}` },
    body,
  });

  if (!response.ok) {
    throw new Error(`The server answered ${response.status} to ${method} ${path || '/'}.`);
  }

  return response.json();
}
