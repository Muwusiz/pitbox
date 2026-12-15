/**
 * "Copy from another car": the other cars that can supply a value for a field.
 */
import type { Db } from './db';
import { formatFieldValue } from './display';
import { escLabel, getEsc } from './escs';
import { getField, type FieldKey } from './fields';
import type { CarWithValues } from './repo';
import { getServo, servoLabel } from './servos';

export interface CopySource {
  carId: string;
  carName: string;
  value: string;
  /** For `best_speed_kmh`: the date it was set, when the other car has one. */
  date?: string;
}

/**
 * Other non-deleted cars with a non-empty stored value for `fieldKey`, sorted
 * by car name (case-insensitive). Calculated fields and `best_speed_date` have
 * no sources of their own.
 */
export function copySources(
  cars: readonly CarWithValues[],
  carId: string,
  fieldKey: FieldKey
): CopySource[] {
  // The cell count has a stepper, which is as quick as copying it.
  if (!getField(fieldKey) || fieldKey === 'best_speed_date' || fieldKey === 'cells') {
    return [];
  }

  const sources: CopySource[] = [];

  for (const car of cars) {
    if (car.id === carId) {
      continue;
    }

    const value = (car.values[fieldKey] ?? '').trim();

    if (value === '') {
      continue;
    }

    const source: CopySource = {
      carId: car.id,
      carName: car.name,
      value,
    };

    if (fieldKey === 'best_speed_kmh') {
      const date = (car.values.best_speed_date ?? '').trim();

      if (date !== '') {
        source.date = date;
      }
    }

    sources.push(source);
  }

  return sources.sort((a, b) => {
    const byName = a.carName.localeCompare(b.carName, undefined, { sensitivity: 'base' });

    if (byName !== 0) {
      return byName;
    }

    return a.carId.localeCompare(b.carId);
  });
}

/** A copied value as the list shows it: with its unit, or the part's name. */
export function copyValueText(db: Db, fieldKey: FieldKey, value: string): string {
  if (fieldKey === 'esc_id') {
    const esc = getEsc(db, value);

    return esc ? escLabel(esc) : value;
  }

  if (fieldKey === 'servo_id') {
    const servo = getServo(db, value);

    return servo ? servoLabel(servo) : value;
  }

  const formatted = formatFieldValue(fieldKey, value);

  return formatted.unit ? `${formatted.value} ${formatted.unit}` : formatted.value;
}
