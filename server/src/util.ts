/**
 * What a request to a garage is for, such as "POST join". The setup code check
 * and the garage both use this, so no spelling of the address gets past the check.
 */
export function actionOf(request: Request): { action: string; id: string } {
  const [, , , what, id] = new URL(request.url).pathname.split('/');

  return { action: `${request.method} ${what ?? ''}`.trim(), id: id ?? '' };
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
