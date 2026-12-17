/**
 * One shared garage: its members, the copy it started from, every change since
 * and its photo files.
 *
 * Changes are never merged here. The server only puts them in one order and
 * passes them on; phones work out the result (src/data/sync.ts).
 */
import { DurableObject } from 'cloudflare:workers';

import {
  CLOSE,
  MAX_PUSH,
  PING,
  PONG,
  type BackupStatus,
  type GarageSummary,
  type NewMember,
  type Person,
  type Role,
  type ServerMessage,
  type WireChange,
  type WireNumberedChange,
} from '../../src/sync/protocol';
import { backUp, backupsAreSetUp } from './github';
import { PhotoStore } from './photos';
import {
  actionOf,
  failure,
  hash,
  hashRecoveryCode,
  isRecord,
  newRecoveryCode,
  readJson,
  sameText,
} from './util';

const ID = /^[A-Za-z0-9_-]{1,80}$/;
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const MAX_NAME = 40;
const MAX_MEMBERS = 20;
const MAX_BASE = 60_000_000;
const MAX_CHANGE = 64_000;
const MAX_CHANGES_A_MINUTE = 6_000;
const INVITE_HOURS = 24;
const BACKUP_HOUR_UTC = 9;
/** Text is stored in pieces, because one row can hold only a few megabytes. */
const PIECE = 1_000_000;

export class Garage extends DurableObject<Env> {
  private readonly sql: SqlStorage;
  private readonly photos: PhotoStore;
  private readonly recent = new Map<string, { minute: number; count: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.photos = new PhotoStore(this.sql, env.PHOTOS, () => this.meta('garage') ?? '');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    const garageId = pathname.split('/')[2];
    const { action, id } = actionOf(request);

    if (action === 'POST') {
      return this.create(garageId, request);
    }

    // Nothing is written for a garage that doesn't exist.
    if (!this.exists()) {
      return failure(404, 'no-garage');
    }

    if (action === 'POST join') {
      return this.join(request);
    }

    if (action === 'POST owner') {
      // The setup code or recovery code was checked on the way in (index.ts).
      return this.replaceOwner(request);
    }

    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      return this.openSocket();
    }

    const person = await this.authenticate(request.headers.get('Authorization'));

    if (!person) {
      return failure(401, 'not-member');
    }

    switch (action) {
      case 'POST invites':
        return this.invite(garageId);
      case 'POST recovery':
        return person.role === 'owner' ? this.makeRecoveryCode() : failure(403, 'owner-only');
      case 'POST backup':
        return person.role === 'owner' ? this.backupNow() : failure(403, 'owner-only');
      case 'POST test-pass':
        return garageId === this.env.DEV_GARAGE
          ? Response.json({ pass: `${garageId}.${person.id}.${await this.testPass(person.id)}` })
          : failure(404, 'not-found');
      case 'GET photos':
        return this.getPhoto(id);
      case 'PUT photos':
        return this.putPhoto(id, request);
      case 'DELETE people':
        return this.removePerson(person, id);
      case 'DELETE':
        return person.role === 'owner' ? this.end() : failure(403, 'owner-only');
      default:
        return failure(404, 'not-found');
    }
  }

  /* ------------------------------ Starting and joining ------------------------------ */

  private exists(): boolean {
    return (
      this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'people'").toArray()
        .length > 0
    );
  }

  private async create(garageId: string, request: Request): Promise<Response> {
    const body = await readJson(request, MAX_BASE);
    const member = isRecord(body) ? readMember(body.member) : null;

    if (!member || !isRecord(body) || !isRecord(body.base)) {
      return failure(400, 'bad-request');
    }

    const keyHash = await hash(member.key);

    if (this.exists()) {
      // The phone tries again when the answer got lost.
      return this.isMember(member.id, keyHash) ? Response.json({}) : failure(409, 'exists');
    }

    const base = JSON.stringify(body.base);

    this.ctx.storage.transactionSync(() => {
      this.sql.exec(`
        CREATE TABLE people (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL,
          key_hash TEXT NOT NULL, joined_at TEXT NOT NULL
        );
        CREATE TABLE invites (
          code_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, used_by TEXT
        );
        CREATE TABLE base (piece INTEGER PRIMARY KEY, body TEXT NOT NULL);
        CREATE TABLE log (seq INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, body TEXT NOT NULL);
        CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      `);
      this.photos.createTables();
      this.setMeta('garage', garageId);

      for (let start = 0; start < base.length; start += PIECE) {
        this.sql.exec('INSERT INTO base (body) VALUES (?)', base.slice(start, start + PIECE));
      }

      this.addPerson(member, keyHash, 'owner');
    });
    await this.scheduleBackup();

    return Response.json({}, { status: 201 });
  }

  private async join(request: Request): Promise<Response> {
    const body = await readJson(request, 10_000);
    const member = isRecord(body) ? readMember(body.member) : null;

    if (!member || !isRecord(body) || typeof body.invite !== 'string') {
      return failure(400, 'bad-request');
    }

    const keyHash = await hash(member.key);
    const inviteHash = await hash(body.invite);

    // Nothing waits from here on, so two phones can't use the same invite.
    if (!this.isMember(member.id, keyHash)) {
      const invite = this.sql
        .exec<{ expires_at: number; used_by: string | null }>(
          'SELECT expires_at, used_by FROM invites WHERE code_hash = ?',
          inviteHash
        )
        .toArray()[0];

      if (!invite) {
        return failure(403, 'invite-unknown');
      }

      if (invite.used_by !== null) {
        return failure(403, 'invite-used');
      }

      if (invite.expires_at < Date.now()) {
        return failure(403, 'invite-expired');
      }

      if (this.people().length >= MAX_MEMBERS) {
        return failure(403, 'full');
      }

      if (this.people().some((person) => person.id === member.id)) {
        return failure(409, 'exists');
      }

      this.sql.exec('UPDATE invites SET used_by = ? WHERE code_hash = ?', member.id, inviteHash);
      this.addPerson(member, keyHash, 'member');
      this.broadcast({ type: 'people', people: this.people() });
    }

    return this.everything();
  }

  /**
   * The owner is back on a phone that lost its key. The new key takes the old
   * one's place, so a lost phone can't get in any more. Someone who was invited
   * back first already has a key, and only becomes the owner.
   */
  private async replaceOwner(request: Request): Promise<Response> {
    const header = request.headers.get('Authorization');

    if (header !== null) {
      const person = await this.authenticate(header);

      if (!person) {
        return failure(409, 'other-garage');
      }

      this.removeOwners(person.id, () =>
        this.sql.exec("UPDATE people SET role = 'owner' WHERE id = ?", person.id)
      );

      return Response.json({ promoted: true });
    }

    const body = await readJson(request, 10_000);
    const owner = this.people().find((person) => person.role === 'owner');
    const sent = isRecord(body) && isRecord(body.member) ? body.member : {};
    // A new phone doesn't know the owner's name.
    const member = readMember({ ...sent, name: sent.name || owner?.name });

    if (!member) {
      return failure(400, 'bad-request');
    }

    const keyHash = await hash(member.key);
    const known = this.person(member.id);

    if (known && (known.role !== 'owner' || known.key_hash !== keyHash)) {
      return failure(409, 'exists');
    }

    // Known already when the phone tries again because the answer got lost.
    if (!known) {
      this.removeOwners(member.id, () => this.addPerson(member, keyHash, 'owner'));
    }

    return this.everything({ garageId: this.meta('garage'), name: member.name });
  }

  /** Shut the old owner out and put another in place, in one step. */
  private removeOwners(except: string, addNext: () => void): void {
    const before = this.people().filter(
      (person) => person.role === 'owner' && person.id !== except
    );

    this.ctx.storage.transactionSync(() => {
      this.sql.exec("DELETE FROM people WHERE role = 'owner' AND id <> ?", except);
      addNext();
    });

    for (const person of before) {
      this.disconnect(CLOSE.notMember, person.id);
    }

    this.broadcast({ type: 'people', people: this.people() });
  }

  private async makeRecoveryCode(): Promise<Response> {
    const code = newRecoveryCode();

    await this.env.DIRECTORY.getByName('all').setCode(
      this.meta('garage') ?? '',
      await hashRecoveryCode(code)
    );

    return Response.json({ code }, { status: 201 });
  }

  /** What tells this garage apart in a list, or null when it isn't shared. */
  summary(id: string): GarageSummary | null {
    if (!this.exists()) {
      return null;
    }

    const { at } = this.sql
      .exec<{ at: string }>(
        `SELECT COALESCE(
          (SELECT json_extract(body, '$.changed_at') FROM log ORDER BY seq DESC LIMIT 1),
          (SELECT MAX(joined_at) FROM people)
        ) AS at`
      )
      .one();

    return { id, people: this.people().map((person) => person.name), changedAt: at };
  }

  /** The garage for a phone that has none of it yet. */
  private everything(more: Record<string, string | null> = {}): Response {
    const rest = JSON.stringify({ ...more, changes: this.changes(0) });

    // The base is JSON already, and can be large.
    return new Response(`{"base":${this.base()},${rest.slice(1)}`, {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  private async invite(garageId: string): Promise<Response> {
    const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex');
    const expiresAt = Date.now() + INVITE_HOURS * 3_600_000;
    const code = `${garageId}.${secret}`;
    const codeHash = await hash(code);

    this.sql.exec('DELETE FROM invites WHERE expires_at < ?', Date.now());
    this.sql.exec('INSERT INTO invites (code_hash, expires_at) VALUES (?, ?)', codeHash, expiresAt);

    return Response.json({ code, expiresAt: new Date(expiresAt).toISOString() }, { status: 201 });
  }

  /* ------------------------------------- People ------------------------------------- */

  private people(): Person[] {
    return this.sql
      .exec<{ id: string; name: string; role: Role }>(
        "SELECT id, name, role FROM people ORDER BY role = 'owner' DESC, joined_at, id"
      )
      .toArray();
  }

  private addPerson(member: NewMember, keyHash: string, role: Role): void {
    this.sql.exec(
      'INSERT INTO people (id, name, role, key_hash, joined_at) VALUES (?, ?, ?, ?, ?)',
      member.id,
      member.name,
      role,
      keyHash,
      new Date().toISOString()
    );
  }

  private isMember(id: string, keyHash: string): boolean {
    return (
      this.sql.exec('SELECT 1 FROM people WHERE id = ? AND key_hash = ?', id, keyHash).toArray()
        .length > 0
    );
  }

  private person(id: string): (Person & { key_hash: string }) | undefined {
    return this.sql
      .exec<{ id: string; name: string; role: Role; key_hash: string }>(
        'SELECT id, name, role, key_hash FROM people WHERE id = ?',
        id
      )
      .toArray()[0];
  }

  /** `Authorization: Bearer <member id>.<key>` */
  private async authenticate(header: string | null): Promise<Person | undefined> {
    const [, id, key] = /^Bearer ([A-Za-z0-9-]+)\.(.+)$/.exec(header ?? '') ?? [];
    const person = id ? this.person(id) : undefined;

    return person && (await sameText(await hash(key), person.key_hash)) ? person : undefined;
  }

  /**
   * Opens test versions and nothing else. It's worked out from the person's key,
   * so each phone always gets the same one and it ends when they're removed.
   */
  private async testPass(memberId: string): Promise<string | null> {
    const person = this.person(memberId);

    return person ? hash(`test-pass:${person.key_hash}`) : null;
  }

  async isTestPass(memberId: string, secret: string): Promise<boolean> {
    const pass = this.exists() ? await this.testPass(memberId) : null;

    return pass !== null && (await sameText(secret, pass));
  }

  /** The owner can remove others; everyone else can only leave. */
  private removePerson(person: Person, id: string): Response {
    if (id === person.id ? person.role === 'owner' : person.role !== 'owner') {
      return failure(403, id === person.id ? 'owner-stays' : 'owner-only');
    }

    this.sql.exec('DELETE FROM people WHERE id = ?', id);

    if (id !== person.id) {
      // They could have made themselves an invite to come back with.
      this.sql.exec('DELETE FROM invites');
    }

    this.disconnect(CLOSE.notMember, id);
    this.broadcast({ type: 'people', people: this.people() });

    return Response.json({});
  }

  /** Stop sharing. Everyone keeps the copy on their phone. */
  private async end(): Promise<Response> {
    await this.env.DIRECTORY.getByName('all').remove(this.meta('garage') ?? '');
    this.disconnect(CLOSE.ended);
    await this.photos.removeAll();
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();

    return Response.json({});
  }

  /* ------------------------------------ Live sync ------------------------------------ */

  private openSocket(): Response {
    const { 0: client, 1: server } = new WebSocketPair();

    // Accepting through ctx lets the object sleep while phones stay connected.
    this.ctx.acceptWebSocket(server);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const message = parseMessage(raw);

    if (!message) {
      socket.close(CLOSE.badMessage, 'Bad message');
      return;
    }

    if (message.type === 'hello') {
      const person = this.exists()
        ? await this.authenticate(`Bearer ${message.member}.${message.key}`)
        : undefined;

      if (!person) {
        socket.close(CLOSE.notMember, 'Not a member');
        return;
      }

      this.welcome(socket, person.id, message.after);
      return;
    }

    const person = this.person(memberOf(socket) ?? '');

    if (!person) {
      socket.close(CLOSE.notMember, 'Not a member');
      return;
    }

    if (this.isTooFast(person.id, message.changes.length)) {
      socket.close(CLOSE.tooFast, 'Too fast');
      return;
    }

    await this.save(socket, person, message.changes);
  }

  webSocketClose(): void {
    // Nothing to clean up. The handler is needed for the runtime to answer the close.
  }

  /** No waiting in here: a change saved halfway through would be missed. */
  private welcome(socket: WebSocket, memberId: string, after: number): void {
    const missed = this.changes(after);

    socket.serializeAttachment({ member: memberId });
    send(socket, {
      type: 'welcome',
      now: Date.now(),
      latest: this.latest(),
      people: this.people(),
      photos: this.photos.ids(),
      backup: this.backupStatus(),
    });

    for (let start = 0; start < missed.length; start += 500) {
      send(socket, { type: 'changes', changes: missed.slice(start, start + 500) });
    }
  }

  private async save(socket: WebSocket, person: Person, changes: WireChange[]): Promise<void> {
    const saved: WireNumberedChange[] = [];
    const repeated: WireNumberedChange[] = [];
    const removedPhotos: string[] = [];

    for (const change of changes) {
      if (change.kind === 'purge' && person.role !== 'owner') {
        socket.close(CLOSE.badMessage, 'Only the owner can remove photos for good');
        return;
      }
    }

    this.ctx.storage.transactionSync(() => {
      for (const change of changes) {
        const known = this.sql
          .exec<{ seq: number; body: string }>(
            'SELECT seq, body FROM log WHERE id = ?',
            change.id
          )
          .toArray()[0];

        if (known) {
          // Sent again after a dropped connection.
          repeated.push({ seq: known.seq, change: JSON.parse(known.body) });
          continue;
        }

        const body: WireChange = {
          ...change,
          changed_at: this.possibleTime(change.changed_at),
          author: person.name,
        };
        const { seq } = this.sql
          .exec<{ seq: number }>(
            'INSERT INTO log (id, body) VALUES (?, ?) RETURNING seq',
            change.id,
            JSON.stringify(body)
          )
          .one();

        saved.push({ seq, change: body });

        if (change.kind === 'purge' && change.target_id) {
          removedPhotos.push(change.target_id);
        }
      }
    });

    if (repeated.length > 0) {
      send(socket, { type: 'changes', changes: repeated });
    }

    if (saved.length > 0) {
      this.broadcast({ type: 'changes', changes: saved });
    }

    for (const id of removedPhotos) {
      await this.photos.remove(id);
    }

    if (saved.length > 0) {
      await this.scheduleBackup();
    }
  }

  /**
   * A phone whose clock runs ahead can't make its edits win for ever. Its times
   * become now, one millisecond apart to keep their order.
   */
  private possibleTime(at: string): string {
    if (Date.parse(at) <= Date.now()) {
      return at;
    }

    const time = Math.max(Date.now(), Number(this.meta('last-fixed-time') ?? 0) + 1);

    this.setMeta('last-fixed-time', String(time));

    return new Date(time).toISOString();
  }

  private isTooFast(memberId: string, count: number): boolean {
    const minute = Math.floor(Date.now() / 60_000);
    const before = this.recent.get(memberId);
    const total = (before?.minute === minute ? before.count : 0) + count;

    this.recent.set(memberId, { minute, count: total });

    return total > MAX_CHANGES_A_MINUTE;
  }

  private broadcast(message: ServerMessage): void {
    for (const socket of this.ctx.getWebSockets()) {
      if (memberOf(socket) !== null) {
        send(socket, message);
      }
    }
  }

  private disconnect(code: number, memberId?: string): void {
    for (const socket of this.ctx.getWebSockets()) {
      if (memberId === undefined || memberOf(socket) === memberId) {
        socket.serializeAttachment(null);
        socket.close(code, 'Closed');
      }
    }
  }

  /* -------------------------------------- Data -------------------------------------- */

  private base(): string {
    return this.sql
      .exec<{ body: string }>('SELECT body FROM base ORDER BY piece')
      .toArray()
      .map((row) => row.body)
      .join('');
  }

  private changes(after: number): WireNumberedChange[] {
    return this.sql
      .exec<{ seq: number; body: string }>(
        'SELECT seq, body FROM log WHERE seq > ? ORDER BY seq',
        after
      )
      .toArray()
      .map((row) => ({ seq: row.seq, change: JSON.parse(row.body) as WireChange }));
  }

  private latest(): number {
    return (
      this.sql.exec<{ seq: number | null }>('SELECT MAX(seq) AS seq FROM log').one().seq ?? 0
    );
  }

  private meta(key: string): string | null {
    return (
      this.sql.exec<{ value: string }>('SELECT value FROM meta WHERE key = ?', key).toArray()[0]
        ?.value ?? null
    );
  }

  private setMeta(key: string, value: string): void {
    this.sql.exec('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
  }

  /* ------------------------------------- Photos ------------------------------------- */

  private async getPhoto(id: string): Promise<Response> {
    const bytes = ID.test(id) ? await this.photos.get(id) : null;

    return bytes
      ? new Response(bytes, { headers: { 'Content-Type': 'image/jpeg' } })
      : failure(404, 'no-photo');
  }

  private async putPhoto(id: string, request: Request): Promise<Response> {
    if (!ID.test(id)) {
      return failure(400, 'bad-request');
    }

    const problem = await this.photos.put(id, await request.arrayBuffer());

    if (problem) {
      return failure(413, problem);
    }

    this.broadcast({ type: 'photo', id });
    await this.scheduleBackup();

    return Response.json({}, { status: 201 });
  }

  /* ------------------------------------- Backup ------------------------------------- */

  private backupStatus(): BackupStatus | null {
    return backupsAreSetUp(this.env)
      ? { at: this.meta('backup-at'), failed: this.meta('backup-failed') === '1' }
      : null;
  }

  /** Once a night, and only when something changed. */
  private async scheduleBackup(): Promise<void> {
    if (!backupsAreSetUp(this.env) || (await this.ctx.storage.getAlarm()) !== null) {
      return;
    }

    const next = new Date();

    next.setUTCHours(BACKUP_HOUR_UTC, 0, 0, 0);

    if (next.getTime() <= Date.now()) {
      next.setUTCDate(next.getUTCDate() + 1);
    }

    await this.ctx.storage.setAlarm(next);
  }

  async alarm(): Promise<void> {
    if (this.exists()) {
      await this.runBackup();
    }
  }

  private async backupNow(): Promise<Response> {
    if (!backupsAreSetUp(this.env)) {
      return failure(409, 'backup-not-set-up');
    }

    return (await this.runBackup()) ? Response.json(this.backupStatus()) : failure(502, 'backup');
  }

  private async runBackup(): Promise<boolean> {
    try {
      const finished = await backUp(this.env, {
        garageId: this.meta('garage') ?? '',
        base: () => this.base(),
        changes: this.changes(0),
        photoIds: this.photos.ids(),
        photo: (id) => this.photos.get(id),
      });

      this.setMeta('backup-failed', '0');

      if (finished) {
        this.setMeta('backup-at', new Date().toISOString());
      } else {
        // One run can only send so many photos. Carry on in a minute.
        await this.ctx.storage.setAlarm(Date.now() + 60_000);
      }

      return true;
    } catch (error) {
      console.error('Backup failed', error instanceof Error ? error.message : error);
      this.setMeta('backup-failed', '1');
      await this.scheduleBackup();

      return false;
    }
  }
}

function send(socket: WebSocket, message: ServerMessage): void {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // It's closing. The phone asks for what it missed when it connects again.
  }
}

function memberOf(socket: WebSocket): string | null {
  return (socket.deserializeAttachment() as { member?: string } | null)?.member ?? null;
}

function readMember(value: unknown): NewMember | null {
  if (!isRecord(value)) {
    return null;
  }

  const { id, name, key } = value;

  return typeof id === 'string' &&
    /^[A-Za-z0-9-]{1,80}$/.test(id) &&
    typeof name === 'string' &&
    name.trim() !== '' &&
    name.length <= MAX_NAME &&
    typeof key === 'string' &&
    key.length >= 32 &&
    key.length <= 200
    ? { id, name: name.trim(), key }
    : null;
}

type Incoming =
  | { type: 'hello'; member: string; key: string; after: number }
  | { type: 'push'; changes: WireChange[] };

function parseMessage(raw: string | ArrayBuffer): Incoming | null {
  let value: unknown;

  try {
    value = typeof raw === 'string' ? JSON.parse(raw) : null;
  } catch {
    return null;
  }

  if (!isRecord(value)) {
    return null;
  }

  const { type, member, key, after, changes } = value;

  if (
    type === 'hello' &&
    typeof member === 'string' &&
    typeof key === 'string' &&
    Number.isSafeInteger(after)
  ) {
    return { type, member, key, after: after as number };
  }

  if (type === 'push' && Array.isArray(changes) && changes.length <= MAX_PUSH) {
    const read = changes.map(readChange);

    return read.includes(null) ? null : { type, changes: read as WireChange[] };
  }

  return null;
}

function readChange(value: unknown): WireChange | null {
  if (!isRecord(value) || JSON.stringify(value).length > MAX_CHANGE) {
    return null;
  }

  const text = (key: string) => (typeof value[key] === 'string' ? (value[key] as string) : null);
  const id = text('id');
  const kind = text('kind');
  const target = text('target');
  const at = text('changed_at');

  if (!id || !ID.test(id) || !kind || !target || !at || !TIME.test(at) || !Date.parse(at)) {
    return null;
  }

  return {
    id,
    car_id: text('car_id'),
    kind,
    target,
    target_id: text('target_id'),
    field_key: text('field_key'),
    old_value: text('old_value'),
    new_value: text('new_value'),
    undoes_id: text('undoes_id'),
    changed_at: at,
    author: null,
    detail: text('detail'),
  };
}
