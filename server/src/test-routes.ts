/**
 * Requests for the test version. Phones ask with a pass (garage.ts); the PC that
 * publishes has UPLOAD_KEY. Without DEV_GARAGE and UPLOAD_KEY this is all off.
 */
import { failure, isRecord, readJson, sameText } from './util';

const MAX_FILE = 30_000_000;
const MIN_UPLOAD_KEY = 32;
const PASS = /^([0-9a-f-]{36})\.([A-Za-z0-9-]{1,80})\.([0-9a-f]{64})$/;
/** What Expo's update library asks for and gets. */
const PROTOCOL = { 'expo-protocol-version': '1', 'expo-sfv-version': '0' };

export async function testVersion(request: Request, env: Env): Promise<Response> {
  const [, , what, hash = ''] = new URL(request.url).pathname.split('/');
  const store = env.TEST_VERSION.getByName('all');

  if (request.method === 'GET') {
    if (!(await hasPass(request, env))) {
      return failure(404, 'not-found');
    }

    if (what === 'files') {
      const bytes = await store.file(hash);

      return bytes
        ? new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } })
        : failure(404, 'not-found');
    }

    const manifest = what === undefined ? await store.manifest() : null;

    // A test version only runs on the release it was made for.
    if (!manifest || manifest.runtime !== request.headers.get('expo-runtime-version')) {
      return new Response(null, { status: 204, headers: PROTOCOL });
    }

    return new Response(manifest.body, {
      headers: {
        ...PROTOCOL,
        'Content-Type': 'application/expo+json',
        'Cache-Control': 'private, max-age=0',
        'expo-signature': manifest.signature,
      },
    });
  }

  if (!(await hasUploadKey(request, env))) {
    return failure(404, 'not-found');
  }

  if (request.method === 'PUT' && what === 'files') {
    const bytes = await request.arrayBuffer();

    if (bytes.byteLength === 0 || bytes.byteLength > MAX_FILE || (await hashOf(bytes)) !== hash) {
      return failure(400, 'bad-request');
    }

    await store.putFile(hash, bytes);

    return Response.json({});
  }

  if (request.method === 'POST' && (what === 'missing' || what === undefined)) {
    const body = await readJson(request, 5_000_000);

    if (!isRecord(body) || !isHashes(body.files)) {
      return failure(400, 'bad-request');
    }

    const missing = await store.missing(body.files);

    if (what === 'missing') {
      return Response.json({ missing });
    }

    const { manifest, signature, runtime } = body;

    if (
      missing.length > 0 ||
      typeof manifest !== 'string' ||
      typeof signature !== 'string' ||
      typeof runtime !== 'string'
    ) {
      return failure(400, 'bad-request');
    }

    await store.publish({ body: manifest, signature, runtime }, body.files);

    return Response.json({});
  }

  return failure(404, 'not-found');
}

/** The pass stops working when its owner leaves the garage or is removed. */
async function hasPass(request: Request, env: Env): Promise<boolean> {
  const [, garageId, memberId, secret] =
    PASS.exec(request.headers.get('Pitbox-Test-Pass') ?? '') ?? [];

  return (
    garageId !== undefined &&
    garageId === env.DEV_GARAGE &&
    (await env.GARAGE.getByName(garageId).isTestPass(memberId, secret))
  );
}

async function hasUploadKey(request: Request, env: Env): Promise<boolean> {
  const key = env.UPLOAD_KEY ?? '';

  return (
    key.length >= MIN_UPLOAD_KEY &&
    (await sameText(request.headers.get('Authorization') ?? '', `Bearer ${key}`))
  );
}

function isHashes(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length < 2000 &&
    value.every((item) => typeof item === 'string' && /^[A-Za-z0-9_-]{43}$/.test(item))
  );
}

async function hashOf(bytes: ArrayBuffer): Promise<string> {
  return Buffer.from(await crypto.subtle.digest('SHA-256', bytes)).toString('base64url');
}
