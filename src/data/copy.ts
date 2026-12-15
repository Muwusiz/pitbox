/**
 * "Copy from another car": the other cars that can supply a value for a field.
 */
import type { Db } from './db';
import { getField, type FieldKey } from './fields';
import { listCars } from './repo';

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
export function copySources(db: Db, carId: string, fieldKey: FieldKey): CopySource[] {
  if (!getField(fieldKey) || fieldKey === 'best_speed_date') {
    return [];
  }

  const sources: CopySource[] = [];

  for (const car of listCars(db)) {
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
