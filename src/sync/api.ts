/** The sync server's one-off requests. The live connection is in client.ts. */
import type {
  CreateRequest,
  InviteResponse,
  JoinRequest,
  JoinResponse,
  NewMember,
  RecoverRequest,
  RecoverResponse,
  RecoveryCodeResponse,
  Report,
} from './protocol';

export const SERVER_URL =
  process.env.EXPO_PUBLIC_SYNC_URL ?? 'https://pitbox-sync.pitboxx.workers.dev';

/** The server password's header. It keeps its first name for apps already out. */
const PASSWORD_HEADER = 'X-Setup-Code';

const TIMEOUT_MS = 30_000;
/** The first share and joining move the whole garage. */
const LONG_TIMEOUT_MS = 120_000;

const INVITE_CODE = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[0-9a-f]{32}/;

/** What to tell the person, by the server's error code. */
const MESSAGES: Record<string, string> = {
  'setup-code': "That server password isn't right.",
  'invite-unknown': "That invite isn't right. Ask for a new one.",
  'invite-used': 'That invite has been used. Ask for a new one.',
  'invite-expired': 'That invite has expired. Ask for a new one.',
  'no-garage': "That garage isn't shared any more.",
  'not-member': "You're not in this garage any more.",
  full: 'That garage is full.',
  'recovery-code': "That recovery code isn't right.",
  'too-many-reports': 'Too many were sent today. Try again tomorrow.',
  'other-garage': 'That code is for a different garage. Leave this one first.',
};

export class SyncError extends Error {
  constructor(
    message: string,
    /** The server's error code. Missing when the server didn't answer. */
    readonly code?: string
  ) {
    super(message);
  }
}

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

/** A typed or pasted recovery code as the server writes it, or null when it's not one. */
export function findRecoveryCode(text: string): string | null {
  const letters = text
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    // The server never uses the letters that look like digits.
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');

  return letters.length === 20 ? (letters.match(/.{4}/g) ?? []).join('-') : null;
}

/** A link to send. Its page on the server opens Pitbox with the invite filled in. */
export function inviteWebLink(code: string): string {
  return `${SERVER_URL}/join#${code}`;
}

/** Opens Pitbox directly, for the QR code. */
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

    throw new SyncError(
      MESSAGES[code] ?? 'Something went wrong on the server. Try again later.',
      code
    );
  }

  return body as T;
}

export async function createGarage(
  garageId: string,
  serverPassword: string,
  member: NewMember,
  base: unknown
): Promise<void> {
  const body: CreateRequest = { member, base };

  await request('POST', garageUrl(garageId), {
    headers: { [PASSWORD_HEADER]: serverPassword },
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

/** With `who`, someone already in the garage becomes its owner. */
export function recoverGarage(
  code: string,
  as: { who: Credentials } | { member: NewMember }
): Promise<RecoverResponse> {
  const body: RecoverRequest =
    'who' in as ? { code } : { code, member: { id: as.member.id, key: as.member.key } };

  return request('POST', `${SERVER_URL}/recover`, {
    headers: 'who' in as ? authHeader(as.who) : undefined,
    body,
    timeout: LONG_TIMEOUT_MS,
  });
}

/** A new recovery code. Earlier ones stop working. */
export async function makeRecoveryCode(who: Credentials): Promise<string> {
  const { code } = await request<RecoveryCodeResponse>('POST', `${garageUrl(who.garageId)}/recovery`, {
    headers: authHeader(who),
  });

  return code;
}

export function makeInvite(who: Credentials): Promise<InviteResponse> {
  return request('POST', `${garageUrl(who.garageId)}/invites`, { headers: authHeader(who) });
}

/** A problem or an idea, for whoever makes Pitbox. */
export async function sendReport(report: Report): Promise<void> {
  await request('POST', `${SERVER_URL}/reports`, { body: report });
}

/** Null for every garage but the one that can use test versions. */
export async function getTestPass(who: Credentials): Promise<string | null> {
  try {
    const { pass } = await request<{ pass: string }>('POST', `${garageUrl(who.garageId)}/test-pass`, {
      headers: authHeader(who),
    });

    return pass;
  } catch (error) {
    if (error instanceof SyncError && error.code !== undefined) {
      return null;
    }

    throw error;
  }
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

/**
 * True only when the server says so. A phone that was offline when sharing
 * stopped can't tell from its live connection, which just fails to open.
 */
export async function garageEnded(garageId: string): Promise<boolean> {
  try {
    await request('GET', garageUrl(garageId));
  } catch (error) {
    return error instanceof SyncError && error.code === 'no-garage';
  }

  return false;
}

/** Leaving fails this way when the server has already let go of this phone. */
export function alreadyOut(error: unknown): boolean {
  return error instanceof SyncError && (error.code === 'no-garage' || error.code === 'not-member');
}
