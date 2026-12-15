/**
 * Servo library: servo models with a speed and torque rating per voltage.
 * Cars point at a servo through the `servo_id` car value.
 *
 * CONTRACT (fixed by the reviewer; other code is written against these
 * signatures, so don't change them): the M3 data worker fills in the bodies.
 */
import type { Db } from './db';
import { getRepoDeps, type HistoryEntry } from './repo';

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
  created_at: string;
  deleted_at: string | null;
  /** Sorted by voltage, lowest first. */
  ratings: ServoRating[];
}

export interface ServoInput {
  brand: string;
  model: string;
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
  created_at: string;
  deleted_at: string | null;
}

const SERVO_COLUMNS = 'id, brand, model, created_at, deleted_at';
const HISTORY_COLUMNS =
  'id, car_id, kind, target, target_id, field_key, old_value, new_value, undoes_id, changed_at';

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

function serialize(brand: string | null, model: string | null, ratings: ServoRating[]): string {
  return JSON.stringify({ brand, model, ratings });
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
  const ratings = normalizedRatings(input.ratings);

  return db.transaction(() => {
    const { now, uuid } = getRepoDeps();
    const id = uuid();
    const at = now();

    db.run('INSERT INTO servos (id, brand, model, created_at) VALUES (?, ?, ?, ?)', [
      id,
      brand,
      model,
      at,
    ]);

    insertRatings(db, id, ratings);

    writeHistory(db, {
      car_id: null,
      kind: 'create',
      target: 'servo',
      target_id: id,
      field_key: null,
      old_value: null,
      new_value: serialize(brand, model, ratings),
      changed_at: at,
    });

    return requireServo(db, id);
  });
}

/** Replace brand, model and the full set of ratings. */
export function updateServo(db: Db, servoId: string, input: ServoInput): Servo {
  requireValid(input);

  const brand = cleanPart(input.brand);
  const model = cleanPart(input.model);
  const ratings = normalizedRatings(input.ratings);

  return db.transaction(() => {
    const previous = requireServo(db, servoId);
    const at = getRepoDeps().now();

    db.run('UPDATE servos SET brand = ?, model = ? WHERE id = ?', [brand, model, servoId]);
    db.run('DELETE FROM servo_ratings WHERE servo_id = ?', [servoId]);
    insertRatings(db, servoId, ratings);

    writeHistory(db, {
      car_id: null,
      kind: 'edit',
      target: 'servo',
      target_id: servoId,
      field_key: null,
      old_value: serialize(previous.brand, previous.model, previous.ratings),
      new_value: serialize(brand, model, ratings),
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

    writeHistory(db, {
      car_id: null,
      kind: 'delete',
      target: 'servo',
      target_id: servoId,
      field_key: null,
      old_value: serialize(servo.brand, servo.model, servo.ratings),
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

type ServoHistoryInput = Pick<
  HistoryEntry,
  | 'car_id'
  | 'kind'
  | 'target'
  | 'target_id'
  | 'field_key'
  | 'old_value'
  | 'new_value'
  | 'changed_at'
> & { undoes_id?: string | null };

function writeHistory(db: Db, input: ServoHistoryInput): HistoryEntry {
  const entry: HistoryEntry = {
    id: getRepoDeps().uuid(),
    car_id: input.car_id,
    kind: input.kind,
    target: input.target,
    target_id: input.target_id,
    field_key: input.field_key,
    old_value: input.old_value,
    new_value: input.new_value,
    undoes_id: input.undoes_id ?? null,
    changed_at: input.changed_at,
  };

  db.run(
    `INSERT INTO history (${HISTORY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      entry.id,
      entry.car_id,
      entry.kind,
      entry.target,
      entry.target_id,
      entry.field_key,
      entry.old_value,
      entry.new_value,
      entry.undoes_id,
      entry.changed_at,
    ]
  );

  return entry;
}
