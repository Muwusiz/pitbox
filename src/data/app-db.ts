import type { Db } from './db';
import { migrate } from './migrate';

/**
 * Open the app database once and bring it up to the latest schema. Kept apart
 * from the provider so tests can hand it a database they control.
 */
export function prepareDb(open: () => Db): Db {
  const db = open();

  migrate(db);

  return db;
}
