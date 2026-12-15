/**
 * The ids of every garage started on this server. An owner who lost their phone
 * has nothing else to find their garage with.
 */
import { DurableObject } from 'cloudflare:workers';

/** Each one in the list is asked for its details, so a list can't be endless. */
const MAX_LISTED = 40;

export class Directory extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS garages (number INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE)'
    );
  }

  add(id: string): void {
    this.ctx.storage.sql.exec('INSERT OR IGNORE INTO garages (id) VALUES (?)', id);
  }

  remove(id: string): void {
    this.ctx.storage.sql.exec('DELETE FROM garages WHERE id = ?', id);
  }

  ids(): string[] {
    return this.ctx.storage.sql
      .exec<{ id: string }>('SELECT id FROM garages ORDER BY number DESC LIMIT ?', MAX_LISTED)
      .toArray()
      .map((row) => row.id);
  }
}
