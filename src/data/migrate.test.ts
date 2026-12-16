/**
 * @jest-environment node
 */
import { currentVersion, migrate } from './migrate';
import { latestVersion, migrations } from './schema';
import { openTestDb } from './test-db';
import type { Db } from './db';

const EXPECTED_TABLES = [
  'car_values',
  'cars',
  'custom_fields',
  'escs',
  'history',
  'maintenance',
  'photos',
  'prefs',
  'saved_garages',
  'servo_ratings',
  'servos',
  'shared_garage',
  'sync_held',
  'sync_log',
];

const EXPECTED_INDEXES = [
  'car_values_car',
  'history_car_changed_at',
  'history_target',
  'maintenance_car',
  'photos_car',
];

function tableNames(db: Db): string[] {
  return db
    .all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    )
    .map((row) => row.name)
    .sort();
}

function indexNames(db: Db): string[] {
  return db
    .all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%'"
    )
    .map((row) => row.name)
    .sort();
}

function schemaSnapshot(db: Db): string[] {
  return db
    .all<{ type: string; name: string; sql: string | null }>(
      'SELECT type, name, sql FROM sqlite_master ORDER BY type, name'
    )
    .map((row) => `${row.type}:${row.name}:${row.sql}`);
}

/** A database frozen exactly where version 1 left it, as an old install would be. */
function openVersionOneDb(): Db {
  const db = openTestDb();

  db.transaction(() => {
    db.exec(migrations[0].sql);
    db.exec(`PRAGMA user_version = ${migrations[0].version}`);
  });

  return db;
}

describe('migrate', () => {
  it('migrates a fresh database to the latest version with every table present', () => {
    const db = openTestDb();

    expect(currentVersion(db)).toBe(0);
    expect(migrate(db)).toBe(latestVersion);
    expect(currentVersion(db)).toBe(latestVersion);

    expect(tableNames(db)).toEqual(EXPECTED_TABLES);
    expect(indexNames(db)).toEqual(EXPECTED_INDEXES);
  });

  it('does nothing when run a second time', () => {
    const db = openTestDb();

    migrate(db);

    const before = schemaSnapshot(db);

    expect(migrate(db)).toBe(latestVersion);
    expect(schemaSnapshot(db)).toEqual(before);
    expect(currentVersion(db)).toBe(latestVersion);
  });

  it('upgrades a version 1 database that already has data, losing nothing', () => {
    const db = openVersionOneDb();

    db.run(
      "INSERT INTO cars (id, name, sort_order, created_at) VALUES ('car-1', 'Slash', -1, '2026-01-01T00:00:00.000Z')"
    );
    db.run(
      "INSERT INTO car_values (car_id, field_key, value, updated_at) VALUES ('car-1', 'motor', 'Velineon', '2026-01-01T00:00:00.000Z')"
    );
    db.run(
      "INSERT INTO maintenance (id, car_id, text, done, created_at) VALUES ('todo-1', 'car-1', 'Shim the diff', 0, '2026-01-01T00:00:00.000Z')"
    );
    db.run(
      `INSERT INTO history (id, car_id, kind, target, target_id, field_key, old_value, new_value, changed_at)
       VALUES ('hist-1', 'car-1', 'create', 'car', 'car-1', NULL, NULL, 'Slash', '2026-01-01T00:00:00.000Z')`
    );

    expect(migrate(db)).toBe(latestVersion);

    expect(db.get<{ name: string }>('SELECT name FROM cars WHERE id = ?', ['car-1'])).toEqual({
      name: 'Slash',
    });
    expect(
      db.get<{ value: string }>(
        'SELECT value FROM car_values WHERE car_id = ? AND field_key = ?',
        ['car-1', 'motor']
      )
    ).toEqual({ value: 'Velineon' });
    expect(
      db.get<{ text: string }>('SELECT text FROM maintenance WHERE id = ?', ['todo-1'])
    ).toEqual({ text: 'Shim the diff' });
    expect(db.all<{ id: string }>('SELECT id FROM history')).toHaveLength(1);
    expect(tableNames(db)).toEqual(EXPECTED_TABLES);
  });

  it('picks up servo sizes another phone sent before this one had them', () => {
    const db = openTestDb();

    for (const { version, sql } of migrations.filter((migration) => migration.version < 6)) {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${version}`);
    }

    const at = (day: number) => `2026-01-0${day}T00:00:00.000Z`;

    for (const id of ['sized', 'plain']) {
      db.run('INSERT INTO servos (id, brand, created_at) VALUES (?, ?, ?)', [id, 'Savox', at(1)]);
    }

    for (const [index, [id, value]] of [
      ['sized', '{"brand":"Savox","model":null,"size":"Mini","ratings":[]}'],
      ['sized', '{"brand":"Savox","model":null,"size":"Micro","ratings":[]}'],
      ['sized', '{"brand":"Savox","model":null,"ratings":[]}'],
      ['sized', at(4)],
      ['plain', '{"brand":"Savox","model":null,"ratings":[]}'],
    ].entries()) {
      db.run(
        `INSERT INTO history (id, kind, target, target_id, new_value, changed_at)
         VALUES (?, 'edit', 'servo', ?, ?, ?)`,
        [`h${index}`, id, value, at(index + 1)]
      );
    }

    migrate(db);
    expect(db.all('SELECT id, size FROM servos ORDER BY id')).toEqual([
      { id: 'plain', size: null },
      { id: 'sized', size: 'Micro' },
    ]);
  });
});
