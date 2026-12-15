import type { Db } from './db';
import { latestVersion, migrations } from './schema';

/**
 * Bring `db` up to the latest schema version and return the version it ends on.
 *
 * Each migration runs in its own transaction together with the `user_version`
 * bump, so a failure leaves the database at the last fully applied version.
 * Running `migrate` on an up-to-date database does nothing.
 */
export function migrate(db: Db): number {
  let version = currentVersion(db);

  for (const migration of migrations) {
    if (migration.version <= version) {
      continue;
    }

    db.transaction(() => {
      db.exec(migration.sql);
      // The version comes from our own constant list, never from user input.
      db.exec(`PRAGMA user_version = ${migration.version}`);
    });

    version = migration.version;
  }

  return version;
}

export function currentVersion(db: Db): number {
  const row = db.get<{ user_version: number }>('PRAGMA user_version');
  const version = Number(row?.user_version ?? 0);

  return Number.isFinite(version) ? version : 0;
}

export { latestVersion };
