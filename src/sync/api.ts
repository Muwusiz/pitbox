/** The sync server's one-off requests. The live connection is in client.ts. */
import type {
  CreateRequest,
  GarageList,
  GarageSummary,
  InviteResponse,
  JoinRequest,
  JoinResponse,
  NewMember,
  RecoverRequest,
} from './protocol';

export const SERVER_URL =
  process.env.EXPO_PUBLIC_SYNC_URL ?? 'https://pitbox-sync.pitboxx.workers.dev';

const TIMEOUT_MS = 30_000;
/** The first share and joining move the whole garage. */
const LONG_TIMEOUT_MS = 120_000;

const INVITE_CODE = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[0-9a-f]{32}/;

/** What to tell the person, by the server's error code. */
const MESSAGES: Record<string, string> = {
  'setup-code': "That setup code isn't right.",
  'invite-unknown': "That invite isn't right. Ask for a new one.",
  'invite-used': 'That invite has been used. Ask for a new one.',
  'invite-expired': 'That invite has expired. Ask for a new one.',
  'no-garage': "That garage isn't shared any more.",
  'not-member': "You're not in this garage any more.",
  full: 'That garage is full.',
};

export class SyncError extends Error {}

/** A person in a garage, and the key that proves it's them. */
export interface Credentials {
  garageId: string;
  memberId: string;
  key: string;
}

export function garageUrl(garageId: string): string {
  return `${SERVER_URL}/garage/${garageId}`;
}

export function socketUrl(garageId: string): string {
  return garageUrl(garageId).replace(/^http/, 'ws');
}

export function authHeader({ memberId, key }: Credentials): Record<string, string> {
  return { Authorization: `Bearer ${memberId}.${key}` };
}

/** The invite code in a scanned link or pasted text, or null. */
export function findInviteCode(text: string): string | null {
  return INVITE_CODE.exec(text.trim().toLowerCase())?.[0] ?? null;
}

export function inviteLink(code: string): string {
  return `pitbox://join?code=${code}`;
}

async function request<T>(
  method: string,
  url: string,
  options: { headers?: Record<string, string>; body?: unknown; timeout?: number } = {}
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeout ?? TIMEOUT_MS);
  let response: Response;
  let body: unknown;

  try {
    response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...options.headers },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
    body = await response.json();
  } catch {
    throw new SyncError("Can't reach the server. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const code = (body as { error?: string } | null)?.error ?? '';

    throw new SyncError(MESSAGES[code] ?? 'Something went wrong on the server. Try again later.');
  }

  return body as T;
}

export async function createGarage(
  garageId: string,
  setupCode: string,
  member: NewMember,
  base: unknown
): Promise<void> {
  const body: CreateRequest = { member, base };

  await request('POST', garageUrl(garageId), {
    headers: { 'X-Setup-Code': setupCode },
    body,
    timeout: LONG_TIMEOUT_MS,
  });
}

export function joinWithInvite(invite: string, member: NewMember): Promise<JoinResponse> {
  const body: JoinRequest = { member, invite };

  return request('POST', `${garageUrl(invite.split('.')[0])}/join`, {
    body,
    timeout: LONG_TIMEOUT_MS,
  });
}

/** Every garage on the server, for an owner looking for theirs. */
export async function listGarages(setupCode: string): Promise<GarageSummary[]> {
  const { garages } = await request<GarageList>('GET', `${SERVER_URL}/garages`, {
    headers: { 'X-Setup-Code': setupCode },
  });

  return garages;
}

/** Take the owner's place. The owner's old key stops working. */
export function replaceOwner(
  garageId: string,
  setupCode: string,
  member: NewMember
): Promise<JoinResponse> {
  const body: RecoverRequest = { member };

  return request('POST', `${garageUrl(garageId)}/owner`, {
    headers: { 'X-Setup-Code': setupCode },
    body,
    timeout: LONG_TIMEOUT_MS,
  });
}

export function makeInvite(who: Credentials): Promise<InviteResponse> {
  return request('POST', `${garageUrl(who.garageId)}/invites`, { headers: authHeader(who) });
}

/** Remove someone, or leave with your own id. */
export async function removePerson(who: Credentials, memberId: string): Promise<void> {
  await request('DELETE', `${garageUrl(who.garageId)}/people/${memberId}`, {
    headers: authHeader(who),
  });
}

export async function stopSharing(who: Credentials): Promise<void> {
  await request('DELETE', garageUrl(who.garageId), { headers: authHeader(who) });
}
