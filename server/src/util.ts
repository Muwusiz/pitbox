/**
 * What a request to a garage is for, such as "POST join". The setup code check
 * and the garage both use this, so no spelling of the address gets past the check.
 */
export function actionOf(request: Request): { action: string; id: string } {
  const [, , , what, id] = new URL(request.url).pathname.split('/');

  return { action: `${request.method} ${what ?? ''}`.trim(), id: id ?? '' };
}

/** No I, L, O or U, so a code can be read from paper. */
const CODE_LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** 100 random bits, such as "7K2M-9QXA-...": far too many to guess. */
export function newRecoveryCode(): string {
  const letters = [...crypto.getRandomValues(new Uint8Array(20))].map(
    (byte) => CODE_LETTERS[byte % 32]
  );

  return (letters.join('').match(/.{4}/g) ?? []).join('-');
}

/** Case, spaces and dashes don't matter, and look-alike letters count as the digit. */
export function hashRecoveryCode(code: string): Promise<string> {
  return hash(
    `recovery:${code
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, '')
      .replace(/O/g, '0')
      .replace(/[IL]/g, '1')}`
  );
}

export async function readJson(request: Request, limit: number): Promise<unknown> {
  const text = await request.text();

  if (text.length > limit) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function failure(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

export async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

  return Buffer.from(digest).toString('hex');
}

/** Compares hashes in constant time, so timing gives nothing away. */
export async function sameText(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([hash(a), hash(b)]);

  return crypto.subtle.timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
