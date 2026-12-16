/**
 * @jest-environment node
 */
import type { Db } from './db';
import { migrate } from './migrate';
import {
  createCar,
  deleteCar,
  resetRepoDeps,
  setRepoDeps,
  setValue,
  undo,
  type HistoryEntry,
} from './repo';
import {
  addServo,
  carsUsingServo,
  deleteServo,
  evaluateServoInput,
  getServo,
  listServos,
  servoMatches,
  updateServo,
  type ServoInput,
  type ServoRating,
} from './servos';
import { openTestDb } from './test-db';

let clock = 0;
let ids = 0;

function setup(): Db {
  const db = openTestDb();

  migrate(db);

  return db;
}

function history(db: Db): HistoryEntry[] {
  return db.all<HistoryEntry>('SELECT * FROM history ORDER BY rowid ASC');
}

function servoHistory(db: Db): HistoryEntry[] {
  return history(db).filter((entry) => entry.target === 'servo');
}

const rating = (voltage: number, speed: number | null, torque: number | null): ServoRating => ({
  voltage,
  speed_s60: speed,
  torque_kgcm: torque,
});

beforeEach(() => {
  clock = 0;
  ids = 0;
  setRepoDeps({
    now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, 0, clock++)).toISOString(),
    uuid: () => {
      ids += 1;

      return `00000000-0000-4000-8000-${String(ids).padStart(12, '0')}`;
    },
  });
});

afterEach(() => {
  resetRepoDeps();
});

describe('servos', () => {
  it('adds a servo, trims brand and model and sorts ratings by voltage', () => {
    const db = setup();
    const servo = addServo(db, {
      brand: '  Savox  ',
      model: '  SB-2290SG ',
      ratings: [rating(8.4, 0.1, 30), rating(6, 0.15, 22)],
    });

    expect(servo).toMatchObject({
      brand: 'Savox',
      model: 'SB-2290SG',
      deleted_at: null,
      ratings: [rating(6, 0.15, 22), rating(8.4, 0.1, 30)],
    });
    expect(servoHistory(db)).toHaveLength(1);
    expect(servoHistory(db)[0]).toMatchObject({
      car_id: null,
      kind: 'create',
      target: 'servo',
      target_id: servo.id,
      field_key: null,
      old_value: null,
    });
    expect(JSON.parse(servoHistory(db)[0].new_value as string)).toEqual({
      brand: 'Savox',
      model: 'SB-2290SG',
      ratings: [rating(6, 0.15, 22), rating(8.4, 0.1, 30)],
    });
  });

  it('stores empty brand or model as null', () => {
    const db = setup();
    const servo = addServo(db, { brand: '  ', model: 'BLS551', ratings: [] });

    expect(servo.brand).toBeNull();
    expect(servo.model).toBe('BLS551');
  });

  it('replaces all ratings on update and records old and new values', () => {
    const db = setup();
    const servo = addServo(db, {
      brand: 'Savox',
      model: '1257TG',
      ratings: [rating(6, 0.15, 10), rating(7.4, 0.12, 12)],
    });

    const updated = updateServo(db, servo.id, {
      brand: 'Savox',
      model: '1257TG Plus',
      ratings: [rating(8.4, 0.09, 15), rating(6.6, 0.13, 13)],
    });

    expect(updated.model).toBe('1257TG Plus');
    expect(updated.ratings).toEqual([rating(6.6, 0.13, 13), rating(8.4, 0.09, 15)]);
    const entries = servoHistory(db);
    const edit = entries[entries.length - 1];

    expect(edit).toMatchObject({
      car_id: null,
      kind: 'edit',
      target: 'servo',
      target_id: servo.id,
      field_key: null,
    });
    expect(JSON.parse(edit.old_value as string).ratings).toEqual([
      rating(6, 0.15, 10),
      rating(7.4, 0.12, 12),
    ]);
    expect(JSON.parse(edit.new_value as string).ratings).toEqual([
      rating(6.6, 0.13, 13),
      rating(8.4, 0.09, 15),
    ]);
  });

  it('soft deletes a servo, keeps it readable and records the delete', () => {
    const db = setup();
    const servo = addServo(db, {
      brand: 'Savox',
      model: '1257TG',
      ratings: [rating(6, 0.15, 10)],
    });

    const deleted = deleteServo(db, servo.id);

    expect(deleted.deleted_at).not.toBeNull();
    expect(listServos(db)).toEqual([]);
    expect(getServo(db, servo.id)).toEqual(deleted);

    const entries = servoHistory(db);
    const entry = entries[entries.length - 1];

    expect(entry).toMatchObject({
      car_id: null,
      kind: 'delete',
      target: 'servo',
      target_id: servo.id,
      field_key: null,
      new_value: null,
    });
    expect(JSON.parse(entry.old_value as string)).toEqual({
      brand: 'Savox',
      model: '1257TG',
      ratings: [rating(6, 0.15, 10)],
    });

    const before = history(db).length;

    deleteServo(db, servo.id);
    expect(history(db)).toHaveLength(before);
  });

  it('lists active servos sorted by brand then model case-insensitively', () => {
    const db = setup();
    const beta = addServo(db, { brand: 'zeta', model: 'A', ratings: [] });
    const alpha2 = addServo(db, { brand: 'Alpha', model: 'b', ratings: [] });
    const alpha1 = addServo(db, { brand: 'alpha', model: 'A', ratings: [] });
    const removed = addServo(db, { brand: 'AAA', model: 'A', ratings: [] });

    deleteServo(db, removed.id);

    expect(listServos(db).map((servo) => servo.id)).toEqual([
      alpha1.id,
      alpha2.id,
      beta.id,
    ]);
  });

  it('finds non-deleted cars using a servo sorted by name', () => {
    const db = setup();
    const servo = addServo(db, { brand: 'Savox', model: '1257TG', ratings: [] });
    const other = addServo(db, { brand: 'Savox', model: '1258TG', ratings: [] });
    const zed = createCar(db, 'Zed');
    const alpha = createCar(db, 'alpha');
    const removed = createCar(db, 'Removed');

    setValue(db, zed.id, 'servo_id', servo.id);
    setValue(db, alpha.id, 'servo_id', servo.id);
    setValue(db, removed.id, 'servo_id', servo.id);
    setValue(db, alpha.id, 'esc_id', other.id);
    deleteCar(db, removed.id);

    expect(carsUsingServo(db, servo.id)).toEqual([
      { id: alpha.id, name: 'alpha' },
      { id: zed.id, name: 'Zed' },
    ]);
    expect(carsUsingServo(db, other.id)).toEqual([]);
  });

  it('validates servo input with the expected messages', () => {
    const db = setup();
    const valid: ServoInput = {
      brand: 'Savox',
      model: '1257TG',
      ratings: [rating(6, 0.15, 10)],
    };

    expect(evaluateServoInput({ brand: '  ', model: '  ', ratings: [] })).toEqual({
      ok: false,
      error: 'Add a brand or model.',
    });
    expect(
      evaluateServoInput({ ...valid, ratings: [rating(0, 0.1, 10)] })
    ).toEqual({ ok: false, error: 'Voltages must be above 0.' });
    expect(
      evaluateServoInput({ ...valid, ratings: [rating(-1, 0.1, 10)] })
    ).toEqual({ ok: false, error: 'Voltages must be above 0.' });
    expect(
      evaluateServoInput({
        ...valid,
        ratings: [rating(6, 0.1, 10), rating(6, 0.2, 12)],
      })
    ).toEqual({ ok: false, error: 'Each voltage can only be listed once.' });
    expect(
      evaluateServoInput({ ...valid, ratings: [rating(6, 0, 10)] })
    ).toEqual({ ok: false, error: 'Speed and torque must be above 0.' });
    expect(
      evaluateServoInput({ ...valid, ratings: [rating(6, 0.1, -2)] })
    ).toEqual({ ok: false, error: 'Speed and torque must be above 0.' });
    expect(
      evaluateServoInput({ ...valid, ratings: [rating(6, null, null)] })
    ).toEqual({ ok: true });
    expect(evaluateServoInput(valid)).toEqual({ ok: true });

    expect(() =>
      addServo(db, { brand: '', model: '', ratings: [] })
    ).toThrow('Add a brand or model.');
    expect(listServos(db)).toEqual([]);
    expect(servoHistory(db)).toEqual([]);

    const servo = addServo(db, valid);

    expect(() =>
      updateServo(db, servo.id, {
        brand: 'Savox',
        model: '1257TG',
        ratings: [rating(6, -1, 10)],
      })
    ).toThrow('Speed and torque must be above 0.');
    expect(servoHistory(db)).toHaveLength(1);
  });

  it('throws when updating or deleting a missing servo', () => {
    const db = setup();

    expect(() =>
      updateServo(db, 'missing', { brand: 'Savox', model: '1257TG', ratings: [] })
    ).toThrow('Servo missing no longer exists.');
    expect(() => deleteServo(db, 'missing')).toThrow('Servo missing no longer exists.');
  });

  it('undoes and redoes create, edit and delete through history', () => {
    const db = setup();
    const servo = addServo(db, {
      brand: 'Savox',
      model: '1257TG',
      ratings: [rating(6, 0.15, 10)],
    });
    const create = servoHistory(db)[0];

    const undoCreate = undo(db, create.id);

    expect(undoCreate).toMatchObject({
      car_id: null,
      kind: 'undo',
      target: 'servo',
      target_id: servo.id,
      undoes_id: create.id,
    });
    expect(getServo(db, servo.id)?.deleted_at).not.toBeNull();
    expect(listServos(db)).toEqual([]);

    undo(db, undoCreate.id);
    expect(listServos(db).map((item) => item.id)).toEqual([servo.id]);

    updateServo(db, servo.id, {
      brand: 'Savox',
      model: '1257TG Plus',
      ratings: [rating(8.4, 0.09, 15), rating(6.6, 0.13, 13)],
    });
    const edit = servoHistory(db)[servoHistory(db).length - 1];

    const undoEdit = undo(db, edit.id);

    expect(getServo(db, servo.id)).toMatchObject({
      brand: 'Savox',
      model: '1257TG',
      ratings: [rating(6, 0.15, 10)],
    });
    expect(undoEdit).toMatchObject({
      kind: 'undo',
      target: 'servo',
      target_id: servo.id,
      undoes_id: edit.id,
    });
    expect(JSON.parse(undoEdit.new_value as string)).toEqual({
      brand: 'Savox',
      model: '1257TG',
      ratings: [rating(6, 0.15, 10)],
    });

    undo(db, undoEdit.id);
    expect(getServo(db, servo.id)).toMatchObject({
      model: '1257TG Plus',
      ratings: [rating(6.6, 0.13, 13), rating(8.4, 0.09, 15)],
    });

    deleteServo(db, servo.id);
    const remove = servoHistory(db)[servoHistory(db).length - 1];

    undo(db, remove.id);
    expect(getServo(db, servo.id)?.deleted_at).toBeNull();
    expect(listServos(db).map((item) => item.id)).toEqual([servo.id]);

    undo(db, history(db)[history(db).length - 1].id);
    expect(getServo(db, servo.id)?.deleted_at).not.toBeNull();
    expect(listServos(db)).toEqual([]);
  });
});

describe('size', () => {
  const input = { brand: 'Savox', model: 'SB-2290SG', ratings: [] };

  it('is saved, kept when left out, and comes back with undo', () => {
    const db = setup();
    const { id } = addServo(db, input);
    const size = () => getServo(db, id)?.size;

    expect(size()).toBeNull();
    updateServo(db, id, { ...input, size: 'Standard' });
    expect(size()).toBe('Standard');
    updateServo(db, id, { ...input, model: 'S1' });
    expect(size()).toBe('Standard');
    updateServo(db, id, { ...input, size: null });
    expect(size()).toBeNull();

    const [, set, , cleared] = servoHistory(db);

    undo(db, cleared.id);
    expect(size()).toBe('Standard');
    undo(db, set.id);
    expect(size()).toBeNull();
  });

  it('can be searched for', () => {
    const servo = addServo(setup(), { ...input, size: 'Tall boy' });

    expect(servoMatches(servo, ' tall ')).toBe(true);
    expect(servoMatches(servo, 'savox sb')).toBe(true);
    expect(servoMatches(servo, 'micro')).toBe(false);
  });
});
