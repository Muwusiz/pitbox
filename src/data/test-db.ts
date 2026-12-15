/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import type { Db, SqlValue } from './db';

/**
 * In-memory `Db` for Jest, backed by Node's built-in `node:sqlite`. Only tests
 * import this file, so no extra npm package is needed and nothing here ships in
 * the app bundle.
 *
 * Transactions use SQLite savepoints, so nesting is safe: releasing the
 * outermost savepoint commits.
 */
export function openTestDb(): Db {
  const database = new DatabaseSync(':memory:');
  database.exec('PRAGMA foreign_keys = ON;');

  let depth = 0;

  return {
    exec(sql: string): void {
      database.exec(sql);
    },
    run(sql: string, params: SqlValue[] = []): void {
      database.prepare(sql).run(...params);
    },
    all<T>(sql: string, params: SqlValue[] = []): T[] {
      const rows = database.prepare(sql).all(...params);

      return rows.map((row) => ({ ...row }) as unknown as T);
    },
    get<T>(sql: string, params: SqlValue[] = []): T | undefined {
      const row = database.prepare(sql).get(...params);

      return row === undefined ? undefined : (({ ...row } as unknown) as T);
    },
    transaction<T>(fn: () => T): T {
      const savepoint = `sp_${depth}`;

      depth += 1;
      database.exec(`SAVEPOINT ${savepoint}`);

      try {
        const result = fn();

        database.exec(`RELEASE ${savepoint}`);

        return result;
      } catch (error) {
        database.exec(`ROLLBACK TO ${savepoint}`);
        database.exec(`RELEASE ${savepoint}`);

        throw error;
      } finally {
        depth -= 1;
      }
    },
  };
}
