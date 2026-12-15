/**
 * @jest-environment node
 */
import type { Db } from './db';
import { copySources } from './copy';
import type { FieldKey } from './fields';
import { migrate } from './migrate';
import {
  createCar,
  deleteCar,
  listCars,
  resetRepoDeps,
  setRepoDeps,
  setValue,
} from './repo';
import { openTestDb } from './test-db';

let clock = 0;
let ids = 0;

function setup(): Db {
  const db = openTestDb();

  migrate(db);

  return db;
}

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

describe('copySources', () => {
  it('sorts other cars by name, case-insensitively', () => {
    const db = setup();
    const target = createCar(db, 'Target');
    const zed = createCar(db, 'zed');
    const Alpha = createCar(db, 'Alpha');
    const bravo = createCar(db, 'bravo');

    setValue(db, zed.id, 'motor_kv', '2050');
    setValue(db, Alpha.id, 'motor_kv', '1800');
    setValue(db, bravo.id, 'motor_kv', '2200');

    expect(copySources(listCars(db), target.id, 'motor_kv')).toEqual([
      { carId: Alpha.id, carName: 'Alpha', value: '1800' },
      { carId: bravo.id, carName: 'bravo', value: '2200' },
      { carId: zed.id, carName: 'zed', value: '2050' },
    ]);
  });

  it('excludes deleted cars', () => {
    const db = setup();
    const target = createCar(db, 'Target');
    const active = createCar(db, 'Active');
    const deleted = createCar(db, 'Deleted');

    setValue(db, active.id, 'motor', 'Firma 3660');
    setValue(db, deleted.id, 'motor', 'Old motor');
    deleteCar(db, deleted.id);

    expect(copySources(listCars(db), target.id, 'motor')).toEqual([
      { carId: active.id, carName: 'Active', value: 'Firma 3660' },
    ]);
  });

  it('excludes the car itself', () => {
    const db = setup();
    const target = createCar(db, 'Target');
    const other = createCar(db, 'Other');

    setValue(db, target.id, 'motor', 'Mine');
    setValue(db, other.id, 'motor', 'Theirs');

    expect(copySources(listCars(db), target.id, 'motor')).toEqual([
      { carId: other.id, carName: 'Other', value: 'Theirs' },
    ]);
  });

  it('skips empty values and missing values', () => {
    const db = setup();
    const target = createCar(db, 'Target');
    const filled = createCar(db, 'Filled');
    const blank = createCar(db, 'Blank');
    const none = createCar(db, 'None');

    setValue(db, filled.id, 'pinion', '18');
    setValue(db, blank.id, 'pinion', '   ');
    void none;

    expect(copySources(listCars(db), target.id, 'pinion')).toEqual([
      { carId: filled.id, carName: 'Filled', value: '18' },
    ]);
  });

  it('returns nothing for best_speed_date', () => {
    const db = setup();
    const target = createCar(db, 'Target');
    const other = createCar(db, 'Other');

    setValue(db, other.id, 'best_speed_date', '2026-01-02');

    expect(copySources(listCars(db), target.id, 'best_speed_date')).toEqual([]);
  });

  it('returns nothing for calculated or unknown field keys', () => {
    const db = setup();
    const target = createCar(db, 'Target');
    const other = createCar(db, 'Other');

    setValue(db, other.id, 'motor_kv', '2050');

    expect(copySources(listCars(db), target.id, 'fdr' as FieldKey)).toEqual([]);
    expect(copySources(listCars(db), target.id, 'top_speed' as FieldKey)).toEqual([]);
  });

  it('includes the date for best speed when the other car has one', () => {
    const db = setup();
    const target = createCar(db, 'Target');
    const withDate = createCar(db, 'With date');
    const withoutDate = createCar(db, 'Without date');

    setValue(db, withDate.id, 'best_speed_kmh', '80');
    setValue(db, withDate.id, 'best_speed_date', '2026-03-14');
    setValue(db, withoutDate.id, 'best_speed_kmh', '65');

    expect(copySources(listCars(db), target.id, 'best_speed_kmh')).toEqual([
      { carId: withDate.id, carName: 'With date', value: '80', date: '2026-03-14' },
      { carId: withoutDate.id, carName: 'Without date', value: '65' },
    ]);
  });
});
