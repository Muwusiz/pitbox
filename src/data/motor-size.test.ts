/**
 * @jest-environment node
 */
import { migrate } from './migrate';
import { mergeMotorSize } from './motor-size';
import { migrations } from './schema';
import { openTestDb } from './test-db';

const AT = '2026-01-01T00:00:00.000Z';
const row = (car_id: string, field_key: string, value: string) => ({
  car_id,
  field_key,
  value,
  updated_at: AT,
});
const rows = [
  row('both', 'motor', 'Castle 1515'),
  row('both', 'motor_size', ' 4274 '),
  row('size', 'motor_size', '3660'),
  row('same', 'motor', 'Neo 4268'),
  row('same', 'motor_size', '4268'),
  row('none', 'motor', 'Mamba'),
];
const motors = { both: 'Castle 1515 4274', size: '3660', same: 'Neo 4268', none: 'Mamba' };

it('merges motor size into motor when the app updates, with history', () => {
  const db = openTestDb();

  db.transaction(() => {
    for (const { version, sql } of migrations.filter((migration) => migration.version < 4)) {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${version}`);
    }

    for (const id of Object.keys(motors)) {
      db.run('INSERT INTO cars (id, name, sort_order, created_at) VALUES (?, ?, 1, ?)', [id, id, AT]);
    }

    for (const { car_id, field_key, value } of rows) {
      db.run('INSERT INTO car_values VALUES (?, ?, ?, ?)', [car_id, field_key, value, AT]);
    }
  });

  migrate(db);

  const stored = db.all<{ car_id: string; value: string }>(
    "SELECT car_id, value FROM car_values WHERE field_key = 'motor'"
  );

  expect(Object.fromEntries(stored.map(({ car_id, value }) => [car_id, value]))).toEqual(motors);
  expect(
    db.all('SELECT car_id, old_value, new_value FROM history ORDER BY car_id')
  ).toEqual([
    { car_id: 'both', old_value: 'Castle 1515', new_value: 'Castle 1515 4274' },
    { car_id: 'size', old_value: null, new_value: '3660' },
  ]);
});

it('merges them in the rows of an older backup', () => {
  const merged = mergeMotorSize(rows);

  expect(Object.fromEntries(merged.map(({ car_id, value }) => [car_id, value]))).toEqual(motors);
  expect(merged.every((item) => item.field_key === 'motor')).toBe(true);
});
