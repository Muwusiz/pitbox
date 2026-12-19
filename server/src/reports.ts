/**
 * What people send from Settings > Report a problem or Suggest a change, kept
 * until whoever runs the server reads it (reports/read.mjs).
 */
import { DurableObject } from 'cloudflare:workers';

import type { Report, ReportList } from '../../src/sync/protocol';
import { hash, isRecord } from './util';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Anyone can send, so one phone or a crowd can't fill the server. */
const MAX_A_DAY_EACH = 20;
const MAX_A_DAY = 200;
const MAX_KEPT = 2000;

const MAX_TEXT = 4000;
const MAX_INFO = 40;
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** A report as the app sends it, or null when it isn't one. */
export function parseReport(body: unknown): Report | null {
  if (!isRecord(body)) {
    return null;
  }

  const { id, kind, text, app, system } = body;

  return typeof id === 'string' &&
    ID.test(id) &&
    (kind === 'problem' || kind === 'idea') &&
    typeof text === 'string' &&
    text.trim() !== '' &&
    text.length <= MAX_TEXT &&
    typeof app === 'string' &&
    app.length <= MAX_INFO &&
    typeof system === 'string' &&
    system.length <= MAX_INFO
    ? { id, kind, text: text.trim(), app, system }
    : null;
}

export class Reports extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS reports (
        number INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        kind TEXT NOT NULL,
        text TEXT NOT NULL,
        app TEXT NOT NULL,
        system TEXT NOT NULL,
        sent_at TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS senders (sender TEXT NOT NULL, sent_at INTEGER NOT NULL);
    `);
  }

  /** False when too many came in today. Sending the same one again changes nothing. */
  async add(report: Report, address: string): Promise<boolean> {
    const { sql } = this.ctx.storage;
    const now = Date.now();
    // Only to count. It's gone after a day and isn't kept with the report.
    const sender = await hash(`report:${address}`);

    if (sql.exec('SELECT 1 FROM reports WHERE id = ?', report.id).toArray().length > 0) {
      return true;
    }

    sql.exec('DELETE FROM senders WHERE sent_at < ?', now - DAY_MS);

    const { today, own } = sql
      .exec<{ today: number; own: number }>(
        'SELECT COUNT(*) AS today, COUNT(CASE WHEN sender = ? THEN 1 END) AS own FROM senders',
        sender
      )
      .one();

    if (today >= MAX_A_DAY || own >= MAX_A_DAY_EACH) {
      return false;
    }

    sql.exec('INSERT INTO senders (sender, sent_at) VALUES (?, ?)', sender, now);
    sql.exec(
      'INSERT INTO reports (id, kind, text, app, system, sent_at) VALUES (?, ?, ?, ?, ?, ?)',
      report.id,
      report.kind,
      report.text,
      report.app,
      report.system,
      new Date(now).toISOString()
    );
    sql.exec(
      'DELETE FROM reports WHERE number <= (SELECT MAX(number) FROM reports) - ?',
      MAX_KEPT
    );

    return true;
  }

  /** Oldest first. */
  list(all: boolean): ReportList['reports'] {
    return this.ctx.storage.sql
      .exec<{ number: number; sent_at: string } & Record<keyof Report, string>>(
        `SELECT number, id, kind, text, app, system, sent_at FROM reports
         WHERE is_read = 0 OR ? ORDER BY number ASC`,
        all ? 1 : 0
      )
      .toArray()
      .map((row) => ({ ...row, kind: row.kind as Report['kind'] }));
  }

  markRead(through: number): void {
    this.ctx.storage.sql.exec('UPDATE reports SET is_read = 1 WHERE number <= ?', through);
  }
}
