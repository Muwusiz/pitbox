import { openDatabaseSync } from 'expo-sqlite';
import type { Db, SqlValue } from './db';

/**
 * The app database, backed by expo-sqlite's synchronous API.
 *
 * Dev builds share the release app's bundle ID, so they get their own file.
 * Anything the dev build writes can never reach the real garage (PLAN §4).
 */
export function openAppDb(): Db {
  const databaseName = __DEV__ ? 'pitbox-dev.db' : 'pitbox.db';
  const database = openDatabaseSync(databaseName);

  database.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  let depth = 0;

  return {
    exec(sql: string): void {
      database.execSync(sql);
    },
    run(sql: string, params: SqlValue[] = []): void {
      database.runSync(sql, params);
    },
    all<T>(sql: string, params: SqlValue[] = []): T[] {
      return database.getAllSync<T>(sql, params);
    },
    get<T>(sql: string, params: SqlValue[] = []): T | undefined {
      return database.getFirstSync<T>(sql, params) ?? undefined;
    },
    // Savepoints, exactly like test-db.ts, so nested transactions behave the
    // same on the phone as in the tests (withTransactionSync cannot nest).
    transaction<T>(fn: () => T): T {
      const savepoint = `sp_${depth}`;

      depth += 1;
      database.execSync(`SAVEPOINT ${savepoint}`);

      try {
        const result = fn();

        database.execSync(`RELEASE ${savepoint}`);

        return result;
      } catch (error) {
        database.execSync(`ROLLBACK TO ${savepoint}`);
        database.execSync(`RELEASE ${savepoint}`);

        throw error;
      } finally {
        depth -= 1;
      }
    },
  };
}
