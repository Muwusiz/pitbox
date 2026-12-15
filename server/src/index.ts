/**
 * The Pitbox sync server. This Worker only finds the garage a request is for;
 * each garage is one Durable Object (garage.ts). See planning/SHARED-GARAGE.md.
 */
import type { GarageList } from '../../src/sync/protocol';
import { actionOf, failure, sameText } from './util';

export { Directory } from './directory';
export { Garage } from './garage';

const GARAGE_PATH = /^\/garage\/([0-9a-f-]{36})(?:\/|$)/;

/** Starting a garage, and taking the owner's place in one after losing the phone. */
const NEEDS_SETUP_CODE = ['POST', 'POST owner'];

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

  if (request.method === 'GET' && pathname === '/garages') {
    return (await hasSetupCode(request, env)) ? listGarages(env) : failure(403, 'setup-code');
  }

  const garageId = GARAGE_PATH.exec(pathname)?.[1];

  if (!garageId) {
    return failure(404, 'not-found');
  }

  const { action } = actionOf(request);

  if (NEEDS_SETUP_CODE.includes(action) && !(await hasSetupCode(request, env))) {
    return failure(403, 'setup-code');
  }

  if (action === 'POST') {
    // Listed first: a garage missing from the list couldn't be recovered.
    await env.DIRECTORY.getByName('all').add(garageId);
  }

  return env.GARAGE.getByName(garageId).fetch(request);
}

async function hasSetupCode(request: Request, env: Env): Promise<boolean> {
  const code = env.SETUP_CODE ?? '';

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
