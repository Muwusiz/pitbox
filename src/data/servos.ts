/**
 * Servo library: servo models with a speed and torque rating per voltage.
 * Cars point at a servo through the `servo_id` car value.
 *
 * CONTRACT (fixed by the reviewer; other code is written against these
 * signatures, so don't change them): the M3 data worker fills in the bodies.
 */
import type { Db } from './db';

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

/** Validate a servo before saving: brand or model needed, voltages positive and unique. */
export function evaluateServoInput(input: ServoInput): { ok: true } | { ok: false; error: string } {
  void input;
  throw new Error('evaluateServoInput: not implemented yet');
}

export function addServo(db: Db, input: ServoInput): Servo {
  void db;
  void input;
  throw new Error('addServo: not implemented yet');
}

/** Replace brand, model and the full set of ratings. */
export function updateServo(db: Db, servoId: string, input: ServoInput): Servo {
  void db;
  void servoId;
  void input;
  throw new Error('updateServo: not implemented yet');
}

/** Soft delete. Cars that use it keep their `servo_id` and still show it. */
export function deleteServo(db: Db, servoId: string): Servo {
  void db;
  void servoId;
  throw new Error('deleteServo: not implemented yet');
}

/** Non-deleted servos, sorted by brand then model (case-insensitive). */
export function listServos(db: Db): Servo[] {
  void db;
  return [];
}

/** Any servo by id, deleted ones included. */
export function getServo(db: Db, servoId: string): Servo | undefined {
  void db;
  void servoId;
  return undefined;
}

/** Non-deleted cars whose `servo_id` is this servo, sorted by name. */
export function carsUsingServo(db: Db, servoId: string): CarRef[] {
  void db;
  void servoId;
  return [];
}

/** "Savöx SB-2290SG", or just the brand or model when one is missing. */
export function servoLabel(servo: Pick<Servo, 'brand' | 'model'>): string {
  return [servo.brand, servo.model].filter((part) => part && part.trim() !== '').join(' ');
}
