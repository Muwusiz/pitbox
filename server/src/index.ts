/**
 * The Pitbox sync server. This Worker only finds the garage a request is for;
 * each garage is one Durable Object (garage.ts). See planning/SHARED-GARAGE.md.
 */
import { failure, sameText } from './util';

export { Garage } from './garage';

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
  const garageId = GARAGE_PATH.exec(pathname)?.[1];

  if (!garageId) {
    return failure(404, 'not-found');
  }

  if (request.method === 'POST' && pathname === `/garage/${garageId}`) {
    const code = env.SETUP_CODE ?? '';

    if (
      code.length < MIN_SETUP_CODE ||
      !(await sameText(request.headers.get('X-Setup-Code') ?? '', code))
    ) {
      return failure(403, 'setup-code');
    }
  }

  return env.GARAGE.getByName(garageId).fetch(request);
}
