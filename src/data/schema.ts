/**
 * Numbered, additive-only migrations.
 *
 * Rule: a migration may create tables, add columns or add indexes. It must
 * never drop or rename a table or column, and must never rewrite existing rows.
 * Older databases therefore always upgrade in place with nothing lost, which is
 * what `migrate.test.ts` (and every future migration test) checks. Version 4 is
 * the one exception: it edits the motor, with a history row like any edit.
 *
 * Ids are UUID text from `expo-crypto`'s `randomUUID()`. Times are ISO-8601 UTC
 * text (`new Date().toISOString()`), so they sort lexicographically.
 */
import { MERGE_MOTOR_SIZE_SQL } from './motor-size';
import { FILL_SERVO_SIZES_SQL } from './servo-size';

export interface Migration {
  version: number;
  sql: string;
}

export const migrations: Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE cars (
        id         TEXT PRIMARY KEY NOT NULL,
        name       TEXT NOT NULL,
        sort_order REAL NOT NULL,
        created_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE photos (
        id         TEXT PRIMARY KEY NOT NULL,
        car_id     TEXT NOT NULL REFERENCES cars (id),
        file_path  TEXT NOT NULL,
        sort_order REAL NOT NULL,
        created_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE car_values (
        car_id     TEXT NOT NULL REFERENCES cars (id),
        field_key  TEXT NOT NULL,
        value      TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (car_id, field_key)
      );

      CREATE TABLE maintenance (
        id         TEXT PRIMARY KEY NOT NULL,
        car_id     TEXT NOT NULL REFERENCES cars (id),
        text       TEXT NOT NULL,
        done       INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        done_at    TEXT,
        deleted_at TEXT
      );

      CREATE TABLE servos (
        id         TEXT PRIMARY KEY NOT NULL,
        brand      TEXT,
        model      TEXT,
        created_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE servo_ratings (
        servo_id    TEXT NOT NULL REFERENCES servos (id),
        voltage     REAL NOT NULL,
        speed_s60   REAL,
        torque_kgcm REAL,
        PRIMARY KEY (servo_id, voltage)
      );

      CREATE TABLE escs (
        id         TEXT PRIMARY KEY NOT NULL,
        brand      TEXT,
        model      TEXT,
        builtin    INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE history (
        id         TEXT PRIMARY KEY NOT NULL,
        car_id     TEXT REFERENCES cars (id),
        kind       TEXT NOT NULL,
        target     TEXT NOT NULL,
        target_id  TEXT,
        field_key  TEXT,
        old_value  TEXT,
        new_value  TEXT,
        undoes_id  TEXT,
        changed_at TEXT NOT NULL
      );

      CREATE INDEX history_car_changed_at ON history (car_id, changed_at);
      CREATE INDEX car_values_car ON car_values (car_id);
      CREATE INDEX maintenance_car ON maintenance (car_id);
      CREATE INDEX photos_car ON photos (car_id);
    `,
  },
  {
    // Personal preferences for this phone (settings, last export time).
    // Not part of history and never exported.
    version: 2,
    sql: `
      CREATE TABLE prefs (
        key        TEXT PRIMARY KEY NOT NULL,
        value      TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    // Shared garages. `author` is who made a change and `detail` holds what a
    // new car or photo needs to land in the same place on every phone.
    version: 3,
    sql: `
      ALTER TABLE history ADD COLUMN author TEXT;
      ALTER TABLE history ADD COLUMN detail TEXT;
      CREATE INDEX history_target ON history (target, target_id);

      -- At most one row. No row means the garage is only on this phone.
      CREATE TABLE shared_garage (
        only_row    INTEGER PRIMARY KEY CHECK (only_row = 1),
        garage_id   TEXT NOT NULL,
        member_id   TEXT NOT NULL,
        member_name TEXT NOT NULL,
        role        TEXT NOT NULL,
        last_seq    INTEGER NOT NULL DEFAULT 0
      );

      -- The history rows that are shared. seq is NULL until the server has it.
      CREATE TABLE sync_log (
        history_id TEXT PRIMARY KEY NOT NULL REFERENCES history (id),
        seq        INTEGER
      );

      -- Changes this version can't apply yet, kept for after an update.
      CREATE TABLE sync_held (
        id   TEXT PRIMARY KEY NOT NULL,
        seq  INTEGER NOT NULL,
        body TEXT NOT NULL
      );

      -- The garage as it was before it was replaced by joining a shared one.
      CREATE TABLE saved_garages (
        id       TEXT PRIMARY KEY NOT NULL,
        saved_at TEXT NOT NULL,
        body     TEXT NOT NULL
      );
    `,
  },
  {
    // Motor size became part of Motor. The old rows stay, unused.
    version: 4,
    sql: MERGE_MOTOR_SIZE_SQL,
  },
  {
    // Values people add themselves. Cars' values for them are in car_values,
    // under `field-<id>`.
    version: 5,
    sql: `
      CREATE TABLE custom_fields (
        id         TEXT PRIMARY KEY NOT NULL,
        name       TEXT NOT NULL,
        unit       TEXT,
        section    TEXT,
        created_at TEXT NOT NULL,
        deleted_at TEXT
      );
    `,
  },
  {
    version: 6,
    sql: `ALTER TABLE servos ADD COLUMN size TEXT; ${FILL_SERVO_SIZES_SQL}`,
  },
  {
    // A to-do's place in its car's list. Empty for older ones; see `todoPosition`.
    version: 7,
    sql: 'ALTER TABLE maintenance ADD COLUMN position REAL;',
  },
];

export const latestVersion: number = migrations.reduce(
  (newest, migration) => Math.max(newest, migration.version),
  0
);
