/**
 * The newest test version of the app: what it's made of (a signed manifest) and
 * its files. index.ts only lets in people from the garage named in DEV_GARAGE.
 *
 * The signature is made on the PC that publishes, with a key this server never
 * has. Pitbox refuses anything signed with another key, so changing what's
 * stored here isn't enough to run something on a phone.
 */
import { DurableObject } from 'cloudflare:workers';

const PIECE = 1_000_000;

export interface Manifest {
  body: string;
  signature: string;
  runtime: string;
}

export class TestVersion extends DurableObject<Env> {
  private readonly sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS files (
        hash TEXT NOT NULL, piece INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (hash, piece)
      ) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS manifest (
        id INTEGER PRIMARY KEY, body TEXT NOT NULL, signature TEXT NOT NULL, runtime TEXT NOT NULL
      );
    `);
  }

  manifest(): Manifest | null {
    return (
      this.sql
        .exec<{ body: string; signature: string; runtime: string }>(
          'SELECT body, signature, runtime FROM manifest'
        )
        .toArray()[0] ?? null
    );
  }

  file(hash: string): ArrayBuffer | null {
    const pieces = this.sql
      .exec<{ bytes: ArrayBuffer }>('SELECT bytes FROM files WHERE hash = ? ORDER BY piece', hash)
      .toArray();

    return pieces.length > 0 ? joined(pieces.map(({ bytes }) => bytes)) : null;
  }

  putFile(hash: string, bytes: ArrayBuffer): void {
    this.ctx.storage.transactionSync(() => {
      for (let start = 0, piece = 0; start < bytes.byteLength; start += PIECE, piece += 1) {
        this.sql.exec(
          'INSERT OR REPLACE INTO files (hash, piece, bytes) VALUES (?, ?, ?)',
          hash,
          piece,
          bytes.slice(start, start + PIECE)
        );
      }
    });
  }

  /** Which of these files still have to be sent. */
  missing(hashes: string[]): string[] {
    return hashes.filter(
      (hash) => this.sql.exec('SELECT 1 FROM files WHERE hash = ? LIMIT 1', hash).toArray().length === 0
    );
  }

  /** Replaces the version before it, and drops the files only that one used. */
  publish(manifest: Manifest, hashes: string[]): void {
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(
        'INSERT OR REPLACE INTO manifest (id, body, signature, runtime) VALUES (1, ?, ?, ?)',
        manifest.body,
        manifest.signature,
        manifest.runtime
      );
      this.sql.exec(
        'DELETE FROM files WHERE hash NOT IN (SELECT value FROM json_each(?))',
        JSON.stringify(hashes)
      );
    });
  }
}

function joined(pieces: ArrayBuffer[]): ArrayBuffer {
  const bytes = new Uint8Array(pieces.reduce((size, piece) => size + piece.byteLength, 0));
  let offset = 0;

  for (const piece of pieces) {
    bytes.set(new Uint8Array(piece), offset);
    offset += piece.byteLength;
  }

  return bytes.buffer;
}
