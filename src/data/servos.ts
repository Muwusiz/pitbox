/**
 * Servo library: servo models with a speed and torque rating per voltage.
 * Cars point at a servo through the `servo_id` car value.
 *
 * CONTRACT (fixed by the reviewer; other code is written against these
 * signatures, so don't change them): the M3 data worker fills in the bodies.
 */
import type { Db } from './db';
import { getRepoDeps, recordHistory } from './repo';

export interface ServoRating {
  /** Volts, e.g. 6, 7.4, 8.4. Unique per servo. */
  voltage: number;
  /** Seconds per 60°, or null when unknown. */
  speed_s60: number | null;
  /** Canonical kg-cm (display converts to oz-in per settings), or null. */
  torque_kgcm: number | null;
}

export interface Servo {
  id: string;
  brand: string | null;
  model: string | null;
  size: string | null;
  created_at: string;
  deleted_at: string | null;
  /** Sorted by voltage, lowest first. */
  ratings: ServoRating[];
}

export interface ServoInput {
  brand: string;
  model: string;
  /** One of `SERVO_SIZES`, or null for none. Left out, an existing servo keeps its size. */
  size?: string | null;
  ratings: ServoRating[];
}

export interface CarRef {
  id: string;
  name: string;
}

interface ServoRow {
  id: string;
  brand: string | null;
  model: string | null;
  size: string | null;
  created_at: string;
  deleted_at: string | null;
}

const SERVO_COLUMNS = 'id, brand, model, size, created_at, deleted_at';

function cleanPart(value: string): string | null {
  const trimmed = value.trim();

  return trimmed === '' ? null : trimmed;
}

function normalizedRatings(ratings: ServoRating[]): ServoRating[] {
  return ratings
    .map((rating) => ({
      voltage: rating.voltage,
      speed_s60: rating.speed_s60 ?? null,
      torque_kgcm: rating.torque_kgcm ?? null,
    }))
    .sort((a, b) => a.voltage - b.voltage);
}

/**
 * A servo as its history rows hold it. `size` is only there when the change is
 * about a servo with one, so a change from a version without sizes, which never
 * has it, doesn't clear it.
 */
function serialize(
  { brand, model, size, ratings }: Pick<Servo, 'brand' | 'model' | 'size' | 'ratings'>,
  withSize: boolean = size !== null
): string {
  return JSON.stringify(withSize ? { brand, model, size, ratings } : { brand, model, ratings });
}

/** Validate a servo before saving: brand or model needed, voltages positive and unique. */
export function evaluateServoInput(input: ServoInput): { ok: true } | { ok: false; error: string } {
  if (cleanPart(input.brand) === null && cleanPart(input.model) === null) {
    return { ok: false, error: 'Add a brand or model.' };
  }

  const voltages = new Set<number>();

  for (const rating of input.ratings) {
    if (!Number.isFinite(rating.voltage) || rating.voltage <= 0) {
      return { ok: false, error: 'Voltages must be above 0.' };
    }
  }

  for (const rating of input.ratings) {
    if (voltages.has(rating.voltage)) {
      return { ok: false, error: 'Each voltage can only be listed once.' };
    }

    voltages.add(rating.voltage);
  }

  for (const rating of input.ratings) {
    if (
      rating.speed_s60 !== null &&
      rating.speed_s60 !== undefined &&
      (!Number.isFinite(rating.speed_s60) || rating.speed_s60 <= 0)
    ) {
      return { ok: false, error: 'Speed and torque must be above 0.' };
    }

    if (
      rating.torque_kgcm !== null &&
      rating.torque_kgcm !== undefined &&
      (!Number.isFinite(rating.torque_kgcm) || rating.torque_kgcm <= 0)
    ) {
      return { ok: false, error: 'Speed and torque must be above 0.' };
    }
  }

  return { ok: true };
}

function requireValid(input: ServoInput): void {
  const checked = evaluateServoInput(input);

  if (!checked.ok) {
    throw new Error(checked.error);
  }
}

export function addServo(db: Db, input: ServoInput): Servo {
  requireValid(input);

  const brand = cleanPart(input.brand);
  const model = cleanPart(input.model);
  const size = cleanPart(input.size ?? '');
  const ratings = normalizedRatings(input.ratings);

  return db.transaction(() => {
    const { now, uuid } = getRepoDeps();
    const id = uuid();
    const at = now();

    db.run('INSERT INTO servos (id, brand, model, size, created_at) VALUES (?, ?, ?, ?, ?)', [
      id,
      brand,
      model,
      size,
      at,
    ]);

    insertRatings(db, id, ratings);

    recordHistory(db, {
      car_id: null,
      kind: 'create',
      target: 'servo',
      target_id: id,
      field_key: null,
      old_value: null,
      new_value: serialize({ brand, model, size, ratings }),
      changed_at: at,
    });

    return requireServo(db, id);
  });
}

/** Replace brand, model, size and the full set of ratings. */
export function updateServo(db: Db, servoId: string, input: ServoInput): Servo {
  requireValid(input);

  const brand = cleanPart(input.brand);
  const model = cleanPart(input.model);
  const ratings = normalizedRatings(input.ratings);

  return db.transaction(() => {
    const previous = requireServo(db, servoId);
    const size = input.size === undefined ? previous.size : cleanPart(input.size ?? '');
    const withSize = size !== null || previous.size !== null;
    const at = getRepoDeps().now();

    db.run('UPDATE servos SET brand = ?, model = ?, size = ? WHERE id = ?', [
      brand,
      model,
      size,
      servoId,
    ]);
    db.run('DELETE FROM servo_ratings WHERE servo_id = ?', [servoId]);
    insertRatings(db, servoId, ratings);

    recordHistory(db, {
      car_id: null,
      kind: 'edit',
      target: 'servo',
      target_id: servoId,
      field_key: null,
      old_value: serialize(previous, withSize),
      new_value: serialize({ brand, model, size, ratings }, withSize),
      changed_at: at,
    });

    return requireServo(db, servoId);
  });
}

/** Soft delete. Cars that use it keep their `servo_id` and still show it. */
export function deleteServo(db: Db, servoId: string): Servo {
  return db.transaction(() => {
    const servo = requireServo(db, servoId);

    if (servo.deleted_at !== null) {
      return servo;
    }

    const at = getRepoDeps().now();

    db.run('UPDATE servos SET deleted_at = ? WHERE id = ?', [at, servoId]);

    recordHistory(db, {
      car_id: null,
      kind: 'delete',
      target: 'servo',
      target_id: servoId,
      field_key: null,
      old_value: serialize(servo),
      new_value: null,
      changed_at: at,
    });

    return requireServo(db, servoId);
  });
}

/** Non-deleted servos, sorted by brand then model (case-insensitive). */
export function listServos(db: Db): Servo[] {
  const rows = db.all<ServoRow>(
    `SELECT ${SERVO_COLUMNS} FROM servos WHERE deleted_at IS NULL`
  );
  const servos = rows.map((row) => toServo(db, row));

  return servos.sort((a, b) => {
    const brand = compareText(a.brand, b.brand);

    if (brand !== 0) {
      return brand;
    }

    const model = compareText(a.model, b.model);

    if (model !== 0) {
      return model;
    }

    if (a.created_at !== b.created_at) {
      return a.created_at < b.created_at ? -1 : 1;
    }

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** Any servo by id, deleted ones included. */
export function getServo(db: Db, servoId: string): Servo | undefined {
  const row = db.get<ServoRow>(
    `SELECT ${SERVO_COLUMNS} FROM servos WHERE id = ?`,
    [servoId]
  );

  return row ? toServo(db, row) : undefined;
}

/** Non-deleted cars whose `servo_id` is this servo, sorted by name. */
export function carsUsingServo(db: Db, servoId: string): CarRef[] {
  return db.all<CarRef>(
    `SELECT cars.id, cars.name FROM car_values
     JOIN cars ON cars.id = car_values.car_id
     WHERE car_values.field_key = 'servo_id'
       AND car_values.value = ?
       AND cars.deleted_at IS NULL
     ORDER BY LOWER(cars.name) ASC, cars.name ASC, cars.id ASC`,
    [servoId]
  );
}

/** "Savöx SB-2290SG", or just the brand or model when one is missing. */
export function servoLabel(servo: Pick<Servo, 'brand' | 'model'>): string {
  return [servo.brand, servo.model].filter((part) => part && part.trim() !== '').join(' ');
}

/** Whether a servo's brand, model or size has what was searched for. */
export function servoMatches(servo: Servo, query: string): boolean {
  const text = query.trim().toLowerCase();

  return [servoLabel(servo), servo.size ?? ''].some((part) => part.toLowerCase().includes(text));
}

function requireServo(db: Db, servoId: string): Servo {
  const servo = getServo(db, servoId);

  if (!servo) {
    throw new Error(`Servo ${servoId} no longer exists.`);
  }

  return servo;
}

function toServo(db: Db, row: ServoRow): Servo {
  const ratings = db.all<ServoRating>(
    `SELECT voltage, speed_s60, torque_kgcm FROM servo_ratings
     WHERE servo_id = ? ORDER BY voltage ASC`,
    [row.id]
  );

  return {
    id: row.id,
    brand: row.brand,
    model: row.model,
    size: row.size,
    created_at: row.created_at,
    deleted_at: row.deleted_at,
    ratings: ratings.map((rating) => ({
      voltage: rating.voltage,
      speed_s60: rating.speed_s60,
      torque_kgcm: rating.torque_kgcm,
    })),
  };
}

function insertRatings(db: Db, servoId: string, ratings: ServoRating[]): void {
  for (const rating of ratings) {
    db.run(
      `INSERT INTO servo_ratings (servo_id, voltage, speed_s60, torque_kgcm)
       VALUES (?, ?, ?, ?)`,
      [servoId, rating.voltage, rating.speed_s60, rating.torque_kgcm]
    );
  }
}

function compareText(a: string | null, b: string | null): number {
  const left = (a ?? '').toLowerCase();
  const right = (b ?? '').toLowerCase();

  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}
