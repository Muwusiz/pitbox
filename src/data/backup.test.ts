/**
 * @jest-environment node
 */
import { applyBackup, buildBackup, buildExport, formatBackupDate, parseBackup } from './backup';
import type { Db } from './db';
import { seedBuiltinEscs } from './escs';
import { latestVersion, migrate } from './migrate';
import { addPhoto } from './photos';
import { getPref, setPref } from './prefs';
import {
  addTodo,
  createCar,
  deleteCar,
  resetRepoDeps,
  setRepoDeps,
  setValue,
} from './repo';
import { addServo } from './servos';
import { openTestDb } from './test-db';

let clock = 0;
let ids = 0;

const TABLES = [
  'cars',
  'photos',
  'car_values',
  'maintenance',
  'servos',
  'servo_ratings',
  'escs',
  'history',
] as const;

function setup(): Db {
  const db = openTestDb();

  migrate(db);

  return db;
}

function snapshot(db: Db): Record<string, unknown[]> {
  const result: Record<string, unknown[]> = {};

  for (const table of TABLES) {
    result[table] = db.all(`SELECT * FROM ${table} ORDER BY rowid ASC`);
  }

  return result;
}

beforeEach(() => {
  clock = 0;
  ids = 0;
  setRepoDeps({
    now: () => new Date(Date.UTC(2026, 11, 15, 9, 0, 0, clock++)).toISOString(),
    uuid: () => {
      ids += 1;

      return `00000000-0000-4000-8000-${String(ids).padStart(12, '0')}`;
    },
  });
});

afterEach(() => {
  resetRepoDeps();
});

describe('export and import', () => {
  it('round-trips every table and photo into an empty database', () => {
    const source = setup();
    const photos = new Map<string, string>([['photos/car.jpg', 'aGVsbG8=']]);

    seedBuiltinEscs(source);

    const car = createCar(source, 'Slash');
    const esc = source.get<{ id: string }>(
      "SELECT id FROM escs WHERE brand = 'Castle Creations' AND model = 'Mamba X'"
    );
    const servo = addServo(source, {
      brand: 'Savox',
      model: '1258TG',
      ratings: [{ voltage: 6, speed_s60: 0.14, torque_kgcm: 12 }],
    });

    setValue(source, car.id, 'motor', 'Castle 1415');
    setValue(source, car.id, 'esc_id', esc?.id ?? '');
    setValue(source, car.id, 'servo_id', servo.id);
    addPhoto(source, car.id, 'photos/car.jpg');
    addPhoto(source, car.id, 'photos/missing.jpg');
    addTodo(source, car.id, 'Check diffs');

    const deleted = createCar(source, 'Sold car');

    deleteCar(source, deleted.id);
    addPhoto(source, deleted.id, 'photos/car.jpg');

    setPref(source, 'last_export_at', 'source-only');

    const backup = buildBackup(source, (path) => photos.get(path) ?? null);

    expect(backup.format).toBe('pitbox-backup');
    expect(backup.version).toBe(1);
    expect(backup.schemaVersion).toBe(latestVersion);
    expect(backup.exportedAt).toBe(new Date(Date.UTC(2026, 11, 15, 9, 0, 0, clock - 1)).toISOString());
    expect(backup.photoFiles).toEqual({ 'photos/car.jpg': 'aGVsbG8=' });
    expect(Object.keys(backup)).not.toContain('prefs');

    const parsed = parseBackup(JSON.stringify(backup));
    const target = setup();
    const written = new Map<string, string>();
    const summary = applyBackup(target, parsed, 'replace', (path, base64) => {
      written.set(path, base64);
    });

    expect(summary).toEqual({ cars: 2, photos: 3 });
    expect(written).toEqual(photos);
    expect(snapshot(target)).toEqual(snapshot(source));
    expect(getPref(target, 'last_export_at')).toBeNull();
  });

  it('replace wipes the old garage and writes the backup rows', () => {
    const source = setup();
    const car = createCar(source, 'New car');

    setValue(source, car.id, 'motor', 'New motor');
    addPhoto(source, car.id, 'photos/new.jpg');

    const backup = parseBackup(
      JSON.stringify(buildBackup(source, () => 'bmV3'))
    );

    const target = setup();
    const oldCar = createCar(target, 'Old car');

    setValue(target, oldCar.id, 'motor', 'Old motor');
    addPhoto(target, oldCar.id, 'photos/old.jpg');
    addTodo(target, oldCar.id, 'Old todo');
    addServo(target, {
      brand: 'Old',
      model: 'Servo',
      ratings: [{ voltage: 6, speed_s60: null, torque_kgcm: null }],
    });

    const written: string[] = [];
    const summary = applyBackup(target, backup, 'replace', (path) => {
      written.push(path);
    });

    expect(summary).toEqual({ cars: 1, photos: 1 });
    expect(written).toEqual(['photos/new.jpg']);
    expect(target.all('SELECT name FROM cars')).toEqual([{ name: 'New car' }]);
    expect(target.all('SELECT value FROM car_values')).toEqual([{ value: 'New motor' }]);
    expect(target.all('SELECT file_path FROM photos')).toEqual([
      { file_path: 'photos/new.jpg' },
    ]);
    expect(target.all('SELECT text FROM maintenance')).toEqual([]);
    expect(target.all('SELECT * FROM servo_ratings')).toEqual([]);
    expect(target.all('SELECT * FROM servos')).toEqual([]);
    expect(target.all('SELECT * FROM history WHERE car_id = ?', [oldCar.id])).toEqual([]);
  });

  it('merge keeps existing rows, adds missing ones and only writes inserted photo files', () => {
    const source = setup();
    const sharedCar = createCar(source, 'Backup shared');

    setValue(source, sharedCar.id, 'motor', 'Backup motor');
    setValue(source, sharedCar.id, 'pinion', '18');

    const newCar = createCar(source, 'Backup new');

    setValue(source, newCar.id, 'motor', 'New motor');

    const sharedPhoto = addPhoto(source, sharedCar.id, 'photos/shared.jpg');
    const newPhoto = addPhoto(source, sharedCar.id, 'photos/new.jpg');

    const backup = parseBackup(
      JSON.stringify(
        buildBackup(source, (path) =>
          path === 'photos/shared.jpg' ? 'c2hhcmVk' : 'bmV3'
        )
      )
    );

    const target = setup();

    target.run(
      'INSERT INTO cars (id, name, sort_order, created_at) VALUES (?, ?, ?, ?)',
      [sharedCar.id, 'Local shared', 0, '2026-01-01T00:00:00.000Z']
    );
    target.run(
      'INSERT INTO car_values (car_id, field_key, value, updated_at) VALUES (?, ?, ?, ?)',
      [sharedCar.id, 'motor', 'Local motor', '2026-01-01T00:00:00.000Z']
    );
    target.run(
      `INSERT INTO photos (id, car_id, file_path, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [sharedPhoto.id, sharedCar.id, 'photos/local.jpg', 5, '2026-01-01T00:00:00.000Z']
    );
    setPref(target, 'last_export_at', 'local-pref');

    const written = new Map<string, string>();
    const summary = applyBackup(target, backup, 'merge', (path, base64) => {
      written.set(path, base64);
    });

    expect(summary).toEqual({ cars: 1, photos: 1 });
    expect(written).toEqual(new Map([['photos/new.jpg', 'bmV3']]));

    expect(target.all('SELECT id, name FROM cars ORDER BY created_at')).toEqual([
      { id: sharedCar.id, name: 'Local shared' },
      { id: newCar.id, name: 'Backup new' },
    ]);
    expect(
      target.all('SELECT field_key, value FROM car_values WHERE car_id = ? ORDER BY field_key', [
        sharedCar.id,
      ])
    ).toEqual([
      { field_key: 'motor', value: 'Local motor' },
      { field_key: 'pinion', value: '18' },
    ]);
    expect(target.all('SELECT id, file_path FROM photos ORDER BY rowid')).toEqual([
      { id: sharedPhoto.id, file_path: 'photos/local.jpg' },
      { id: newPhoto.id, file_path: 'photos/new.jpg' },
    ]);
    expect(getPref(target, 'last_export_at')).toBe('local-pref');
  });

  it('merge remaps imported built-in ESCs to the local id, in history too', () => {
    const source = setup();

    // Version 0.2.0 and older gave built-ins a random id.
    source.run(
      "INSERT INTO escs (id, brand, model, builtin, created_at) VALUES ('random', 'Castle Creations', 'Mamba X', 1, 'x')"
    );

    const sourceEsc = source.get<{ id: string }>(
      "SELECT id FROM escs WHERE brand = 'Castle Creations' AND model = 'Mamba X'"
    );
    const car = createCar(source, 'Buggy');

    setValue(source, car.id, 'esc_id', sourceEsc?.id ?? '');

    const backup = parseBackup(JSON.stringify(buildBackup(source, () => null)));

    const target = setup();

    seedBuiltinEscs(target);

    const localEsc = target.get<{ id: string }>(
      "SELECT id FROM escs WHERE brand = 'Castle Creations' AND model = 'Mamba X'"
    );
    const escCount = target.get<{ count: number }>('SELECT COUNT(*) AS count FROM escs');
    const sourceEscId = sourceEsc?.id ?? '';
    const localEscId = localEsc?.id ?? '';

    expect(localEscId).not.toBe(sourceEscId);

    const summary = applyBackup(target, backup, 'merge', () => {});

    expect(summary).toEqual({ cars: 1, photos: 0 });
    expect(
      target.all("SELECT id FROM escs WHERE brand = 'Castle Creations' AND model = 'Mamba X'")
    ).toEqual([{ id: localEscId }]);
    expect(target.get<{ count: number }>('SELECT COUNT(*) AS count FROM escs')).toEqual(
      escCount
    );
    expect(
      target.get<{ value: string }>(
        "SELECT value FROM car_values WHERE car_id = ? AND field_key = 'esc_id'",
        [car.id]
      )
    ).toEqual({ value: localEscId });
    expect(
      target.get<{ new_value: string }>(
        "SELECT new_value FROM history WHERE target = 'value' AND field_key = 'esc_id' AND car_id = ?",
        [car.id]
      )
    ).toEqual({ new_value: localEscId });
  });

  it('opens exports from before shared garages', () => {
    const source = setup();

    createCar(source, 'Buggy');

    const old = JSON.parse(JSON.stringify(buildBackup(source, () => null)));

    old.schemaVersion = 2;

    for (const row of old.tables.history) {
      delete row.author;
      delete row.detail;
    }

    const target = setup();

    expect(applyBackup(target, parseBackup(JSON.stringify(old)), 'replace', () => {}).cars).toBe(1);
    expect(target.all('SELECT author, detail FROM history')).toEqual([
      { author: null, detail: null },
    ]);
  });

  it('keeps servo sizes, also from a phone that only had them in its history', () => {
    const source = setup();

    addServo(source, { brand: 'Savox', model: 'S1', size: 'Shorty', ratings: [] });

    const backup = JSON.parse(JSON.stringify(buildBackup(source, () => null)));
    const target = setup();

    applyBackup(target, parseBackup(JSON.stringify(backup)), 'replace', () => {});
    expect(target.all('SELECT size FROM servos')).toEqual([{ size: 'Shorty' }]);

    backup.schemaVersion = 5;
    delete backup.tables.servos[0].size;
    applyBackup(target, parseBackup(JSON.stringify(backup)), 'replace', () => {});
    expect(target.all('SELECT size FROM servos')).toEqual([{ size: 'Shorty' }]);
  });

  it('rejects bad files and backups from a newer app', () => {
    expect(() => parseBackup('not json')).toThrow("This isn't a Pitbox backup.");
    expect(() => parseBackup('{}')).toThrow("This isn't a Pitbox backup.");
    expect(() => parseBackup(JSON.stringify({ format: 'other' }))).toThrow(
      "This isn't a Pitbox backup."
    );

    const source = setup();
    const backup = buildBackup(source, () => null);

    expect(() =>
      parseBackup(JSON.stringify({ ...backup, tables: { cars: [] } }))
    ).toThrow("This isn't a Pitbox backup.");
    expect(() =>
      parseBackup(JSON.stringify({ ...backup, schemaVersion: latestVersion + 1 }))
    ).toThrow('This backup is from a newer version of Pitbox. Update the app first.');
  });

  it('carries settings in an export, and uses them only on replace', () => {
    const source = setup();

    setPref(source, 'accent_color', 'green');
    setPref(source, 'volts_per_cell', '4.2');
    setPref(source, 'last_export_at', '2026-12-01T00:00:00.000Z');

    const backup = parseBackup(JSON.stringify(buildExport(source, () => null)));

    expect(backup.settings).toEqual({ accent_color: 'green', volts_per_cell: '4.2' });
    expect(buildBackup(source, () => null)).not.toHaveProperty('settings');

    const target = setup();

    setPref(target, 'accent_color', 'red');
    setPref(target, 'unit_speed', 'km/h');
    setPref(target, 'last_export_at', '2026-12-10T00:00:00.000Z');

    applyBackup(target, backup, 'merge', () => {});
    expect(getPref(target, 'accent_color')).toBe('red');
    expect(getPref(target, 'volts_per_cell')).toBeNull();

    applyBackup(target, backup, 'replace', () => {});
    expect(getPref(target, 'accent_color')).toBe('green');
    expect(getPref(target, 'volts_per_cell')).toBe('4.2');
    expect(getPref(target, 'unit_speed')).toBeNull();
    expect(getPref(target, 'last_export_at')).toBe('2026-12-10T00:00:00.000Z');
  });

  it('refuses settings that are not text', () => {
    const backup = { ...buildExport(setup(), () => null), settings: { accent_color: 3 } };

    expect(() => parseBackup(JSON.stringify(backup))).toThrow("This isn't a Pitbox backup.");
  });

  it('leaves prefs untouched on replace and merge', () => {
    const source = setup();
    const car = createCar(source, 'Car');
    const backup = parseBackup(JSON.stringify(buildBackup(source, () => null)));

    for (const mode of ['replace', 'merge'] as const) {
      const target = setup();

      setPref(target, 'last_export_at', '2026-12-01T10:00:00.000Z');
      setPref(target, 'volts_per_cell', '4.2');

      const before = target.all('SELECT * FROM prefs ORDER BY key');

      applyBackup(target, backup, mode, () => {});

      expect(target.all('SELECT * FROM prefs ORDER BY key')).toEqual(before);
    }

    expect(car.id).toBeTruthy();
  });

  it('formats a backup date as a short day month year', () => {
    expect(formatBackupDate('2026-12-15T09:00:00.000Z')).toMatch(/^(15 Dec|Dec 15,) 2026$/);
  });
});
