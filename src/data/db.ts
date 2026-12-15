/**
 * The synchronous database surface the data layer is written against.
 *
 * `db.expo.ts` backs this with expo-sqlite on the phone; `test-db.ts` backs it
 * with Node's built-in `node:sqlite` in Jest. Nothing else in `src/data` talks
 * to a SQLite driver directly.
 */
export type SqlValue = string | number | null;

export interface Db {
  /** Run multiple statements. No parameters are bound. */
  exec(sql: string): void;
  /** Run one statement, discarding any result. */
  run(sql: string, params?: SqlValue[]): void;
  /** Run one statement and return every row. */
  all<T>(sql: string, params?: SqlValue[]): T[];
  /** Run one statement and return the first row, or undefined. */
  get<T>(sql: string, params?: SqlValue[]): T | undefined;
  /** Run `fn` inside a single transaction; roll back if it throws. */
  transaction<T>(fn: () => T): T;
}
