/**
 * Versions up to 0.2.0 had a separate "Motor size". It's part of the motor now:
 * "Castle 1515" with size "4274" becomes "Castle 1515 4274".
 */
import type { SqlValue } from './db';

/** The schema version that merged them. */
export const MOTOR_SIZE_MERGED = 4;

/** For a garage on this phone. The change shows in History like any other edit. */
export const MERGE_MOTOR_SIZE_SQL = `
  INSERT OR IGNORE INTO history
    (id, car_id, kind, target, target_id, field_key, old_value, new_value, changed_at)
  SELECT 'motor-size-' || size.car_id, size.car_id, 'edit', 'value', size.car_id, 'motor',
    motor.value, trim(COALESCE(motor.value, '') || ' ' || trim(size.value)),
    strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  FROM car_values size
  LEFT JOIN car_values motor ON motor.car_id = size.car_id AND motor.field_key = 'motor'
  WHERE size.field_key = 'motor_size' AND trim(size.value) <> ''
    AND instr(COALESCE(motor.value, ''), trim(size.value)) = 0;

  INSERT OR REPLACE INTO car_values (car_id, field_key, value, updated_at)
  SELECT history.car_id, 'motor', history.new_value, history.changed_at
  FROM history JOIN car_values size
    ON size.car_id = history.car_id AND size.field_key = 'motor_size'
  WHERE history.id = 'motor-size-' || size.car_id;
`;

type Row = Record<string, SqlValue>;

/** The same for the `car_values` rows of an older backup file. */
export function mergeMotorSize(rows: readonly Row[]): Row[] {
  const sizes = new Map<SqlValue, Row>();
  const merged = new Map<string, Row>();

  for (const row of rows) {
    if (row.field_key === 'motor_size') {
      sizes.set(row.car_id, row);
    } else {
      merged.set(`${row.car_id}/${row.field_key}`, row);
    }
  }

  for (const [carId, size] of sizes) {
    const text = String(size.value).trim();
    const key = `${carId}/motor`;
    const motor = merged.get(key) ?? { ...size, field_key: 'motor', value: '' };
    const value = String(motor.value);

    if (text !== '' && !value.includes(text)) {
      merged.set(key, { ...motor, value: `${value} ${text}`.trim() });
    }
  }

  return [...merged.values()];
}
