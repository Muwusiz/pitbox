/** Saving what was typed, picked or copied on the car screen. */
import type { Db } from './db';
import {
  BEST_SPEED_DATE_KEY,
  DEFAULT_CELLS,
  evaluateFieldInput,
  initialFieldInput,
  stepFieldValue,
  todayDateString,
} from './edit';
import { parseNumber, type FieldKey } from './fields';
import { getCar, setValue } from './repo';

/**
 * Save what's being typed so far, while the keyboard is still open, so the
 * calculated values and other phones follow along. Text that isn't a value yet,
 * such as "." or an empty field, waits for the keyboard to close.
 */
export function saveTypedSoFar(db: Db, carId: string, fieldKey: FieldKey, input: string): void {
  const car = getCar(db, carId);

  if (!car || car.deleted_at !== null || input.trim() === '') {
    return;
  }

  const { valid, changed, value } = evaluateFieldInput(fieldKey, car.values[fieldKey], input);

  if (valid && changed) {
    setCarField(db, carId, fieldKey, value);
  }
}

/**
 * Set or clear one value. The best speed's date goes with the speed: a first
 * or faster speed gets today's, and clearing the speed clears it.
 */
export function setCarField(
  db: Db,
  carId: string,
  fieldKey: FieldKey,
  value: string | null,
  date?: string
): void {
  const before = getCar(db, carId)?.values;

  setValue(db, carId, fieldKey, value);

  if (fieldKey !== 'best_speed_kmh') {
    return;
  }

  const faster = (parseNumber(value) ?? 0) > (parseNumber(before?.best_speed_kmh) ?? 0);
  const current = faster ? undefined : before?.[BEST_SPEED_DATE_KEY];

  setValue(
    db,
    carId,
    BEST_SPEED_DATE_KEY,
    value === null ? null : (date ?? current ?? todayDateString())
  );
}

/**
 * Save the text typed into a row and return the text the row should show now.
 * Emptying the row clears the value. Text that isn't a valid value is dropped,
 * so the row goes back to what it was.
 */
export function saveFieldInput(db: Db, carId: string, fieldKey: FieldKey, input: string): string {
  const car = getCar(db, carId);

  // The car can be deleted, here or on another phone, while its row is open.
  if (!car || car.deleted_at !== null) {
    return input;
  }

  const stored = car.values[fieldKey];

  if (input.trim() === '') {
    if (stored !== undefined) {
      setCarField(db, carId, fieldKey, null);
    }
  } else {
    const { changed, value } = evaluateFieldInput(fieldKey, stored, input);

    if (changed) {
      setCarField(db, carId, fieldKey, value);
    }
  }

  return initialFieldInput(fieldKey, getCar(db, carId)?.values[fieldKey]);
}

/**
 * Step a count by one. Reads the stored value here, not from the screen, so
 * quick taps each count. The first step on an empty cell count sets 3S.
 */
export function stepField(db: Db, carId: string, fieldKey: FieldKey, delta: number): void {
  const stored = getCar(db, carId)?.values[fieldKey];
  const next =
    fieldKey === 'cells' && (stored ?? '').trim() === ''
      ? String(DEFAULT_CELLS)
      : stepFieldValue(fieldKey, stored, delta);

  if (next !== null) {
    setValue(db, carId, fieldKey, next);
  }
}
