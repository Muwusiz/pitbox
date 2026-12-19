/**
 * The Pitbox sync server. This Worker only finds the garage a request is for;
 * each garage is one Durable Object (garage.ts). See planning/SHARED-GARAGE.md.
 */
import type { GarageList, ReportList } from '../../src/sync/protocol';
import { joinPage } from './join-page';
import { parseReport } from './reports';
import { testVersion } from './test-routes';
import { actionOf, failure, hashRecoveryCode, isRecord, readJson, sameText } from './util';

export { Directory } from './directory';
export { Garage } from './garage';
export { Reports } from './reports';
export { TestVersion } from './test-version';

const GARAGE_PATH = /^\/garage\/([0-9a-f-]{36})(?:\/|$)/;

/** A short code could be guessed, and it's all that stops strangers making garages. */
const MIN_SETUP_CODE = 16;

/** The web preview runs on another address. Requests carry a key, never cookies. */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Setup-Code',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    const response = await route(request, env);

    if (response.webSocket) {
      return response;
    }

    const open = new Response(response.body, response);

    for (const [name, value] of Object.entries(CORS)) {
      open.headers.set(name, value);
    }

    return open;
  },
} satisfies ExportedHandler<Env>;

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);

  if (request.method === 'GET' && pathname === '/join') {
    return joinPage();
  }

  if (request.method === 'GET' && pathname === '/garages') {
    return (await hasSetupCode(request, env)) ? listGarages(env) : failure(403, 'setup-code');
  }

  if (request.method === 'POST' && pathname === '/recover') {
    return recover(request, env);
  }

  if (pathname === '/reports' || pathname === '/reports/read') {
    return reports(request, env);
  }

  if (pathname === '/test-version' || pathname.startsWith('/test-version/')) {
    return testVersion(request, env);
  }

  const garageId = GARAGE_PATH.exec(pathname)?.[1];

  if (!garageId) {
    return failure(404, 'not-found');
  }

  const { action } = actionOf(request);

  // Pitbox 0.2.1 recovers a garage with the setup code. Later ones use /recover.
  if (action === 'POST owner' && !(await hasSetupCode(request, env))) {
    return failure(403, 'setup-code');
  }

  if (action === 'POST') {
    if (!(await hasSetupCode(request, env)) && !(await hasStartKey(request, env))) {
      return failure(403, 'setup-code');
    }

    // Listed first: a garage missing from the list couldn't be recovered.
    await env.DIRECTORY.getByName('all').add(garageId);
  }

  return env.GARAGE.getByName(garageId).fetch(request);
}

/** Anyone can send a report. Reading them needs the setup code. */
async function reports(request: Request, env: Env): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const store = env.REPORTS.getByName('all');

  if (request.method === 'POST' && pathname === '/reports') {
    const report = parseReport(await readJson(request, 10_000));

    if (!report) {
      return failure(400, 'bad-request');
    }

    return (await store.add(report, request.headers.get('CF-Connecting-IP') ?? ''))
      ? Response.json({})
      : failure(429, 'too-many-reports');
  }

  if (!(await hasSetupCode(request, env))) {
    return failure(403, 'setup-code');
  }

  if (request.method === 'GET' && pathname === '/reports') {
    return Response.json({
      reports: await store.list(searchParams.has('all')),
    } satisfies ReportList);
  }

  if (request.method === 'POST' && pathname === '/reports/read') {
    const body = await readJson(request, 1000);

    if (!isRecord(body) || !Number.isSafeInteger(body.through)) {
      return failure(400, 'bad-request');
    }

    await store.markRead(body.through as number);

    return Response.json({});
  }

  return failure(404, 'not-found');
}

/** Recovery codes open one garage each, so nothing else has to be asked. */
async function recover(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request, 10_000);

  if (!isRecord(body) || typeof body.code !== 'string') {
    return failure(400, 'bad-request');
  }

  const garageId = await env.DIRECTORY.getByName('all').findByCode(
    await hashRecoveryCode(body.code)
  );

  if (!garageId) {
    return failure(403, 'recovery-code');
  }

  const authorization = request.headers.get('Authorization');

  return env.GARAGE.getByName(garageId).fetch(`https://garage/garage/${garageId}/owner`, {
    method: 'POST',
    headers: authorization ? { Authorization: authorization } : {},
    body: JSON.stringify({ member: body.member }),
  });
}

/** Opens every garage on the server, so only whoever runs it should have it. */
function hasSetupCode(request: Request, env: Env): Promise<boolean> {
  return hasCode(request, env.SETUP_CODE);
}

/** Only starts garages, so it can be given out or built into the app. */
function hasStartKey(request: Request, env: Env): Promise<boolean> {
  return hasCode(request, env.START_KEY);
}

async function hasCode(request: Request, code = ''): Promise<boolean> {
  return (
    code.length >= MIN_SETUP_CODE &&
    (await sameText(request.headers.get('X-Setup-Code') ?? '', code))
  );
}

/** The garages on this server that are still shared, the last changed first. */
async function listGarages(env: Env): Promise<Response> {
  const ids = await env.DIRECTORY.getByName('all').ids();
  const found = await Promise.all(ids.map((id) => env.GARAGE.getByName(id).summary(id)));
  const garages = found
    .flatMap((garage) => (garage ? [garage] : []))
    .sort((a, b) => b.changedAt.localeCompare(a.changedAt));

  return Response.json({ garages } satisfies GarageList);
}
