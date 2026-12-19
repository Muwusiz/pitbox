/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';

import { saveFieldInput, saveTypedSoFar, setCarField, stepField } from './car-edit';
import { carSections, hasDetails } from './car-sections';
import { todayDateString } from './edit';
import { MAX_NOTES_LENGTH } from './fields';
import { carTimeline, describeEntry } from './history';
import { migrate } from './migrate';
import { createCar, deleteCar, duplicateCar, getCar, resetRepoDeps, setRepoDeps } from './repo';
import { openTestDb } from './test-db';

beforeEach(() => setRepoDeps({ uuid: () => randomUUID() }));
afterEach(() => resetRepoDeps());

function setup() {
  const db = openTestDb();

  migrate(db);

  const { id } = createCar(db, 'Slash');
  const values = () => getCar(db, id)?.values;
  const changes = () => db.all('SELECT id FROM history').length;

  return { db, id, values, changes };
}

describe('saveFieldInput', () => {
  it('saves, tidies and clears typed text', () => {
    const { db, id, values, changes } = setup();

    expect(saveFieldInput(db, id, 'weight_g', ' 5 ')).toBe('5.0');
    expect(values()?.weight_g).toBe('2268');

    const before = changes();

    expect(saveFieldInput(db, id, 'weight_g', '5.0')).toBe('5.0');
    expect(changes()).toBe(before);

    expect(saveFieldInput(db, id, 'weight_g', '')).toBe('');
    expect(values()?.weight_g).toBeUndefined();
    expect(saveFieldInput(db, id, 'weight_g', '')).toBe('');
    expect(changes()).toBe(before + 1);
  });

  it('goes back to the old value when the text is not valid', () => {
    const { db, id, values } = setup();

    saveFieldInput(db, id, 'pinion', '17');

    expect(saveFieldInput(db, id, 'pinion', '17.5')).toBe('17');
    expect(values()?.pinion).toBe('17');
  });

  it('does nothing for a car that is gone', () => {
    const { db, id, changes } = setup();

    deleteCar(db, id);

    const before = changes();

    saveFieldInput(db, id, 'pinion', '17');
    expect(changes()).toBe(before);
  });

  it('keeps the best speed and its date together', () => {
    const { db, id, values } = setup();

    saveFieldInput(db, id, 'best_speed_kmh', '54.2');
    expect(values()).toMatchObject({ best_speed_kmh: '87.23', best_speed_date: todayDateString() });

    setCarField(db, id, 'best_speed_kmh', '90', '2026-05-01');
    saveFieldInput(db, id, 'best_speed_kmh', '50');
    expect(values()?.best_speed_date).toBe('2026-05-01');

    // A faster run was set today.
    saveFieldInput(db, id, 'best_speed_kmh', '60');
    expect(values()?.best_speed_date).toBe(todayDateString());

    saveFieldInput(db, id, 'best_speed_kmh', '');
    expect(values()).toEqual({});
  });
});

it('saves typing so far, but not half-typed or empty text', () => {
  const { db, id, values, changes } = setup();

  saveTypedSoFar(db, id, 'motor_kv', '20');
  expect(values()?.motor_kv).toBe('20');
  saveTypedSoFar(db, id, 'motor_kv', '2050');
  expect(values()?.motor_kv).toBe('2050');

  const before = changes();

  saveTypedSoFar(db, id, 'motor_kv', '2050');
  saveTypedSoFar(db, id, 'motor_kv', '2050.');
  saveTypedSoFar(db, id, 'motor_kv', '');
  expect(values()?.motor_kv).toBe('2050');
  expect(changes()).toBe(before);
});

it('steps counts, starting an empty cell count at 3S', () => {
  const { db, id, values } = setup();

  stepField(db, id, 'cells', 1);
  expect(values()?.cells).toBe('3');
  stepField(db, id, 'cells', 1);
  expect(values()?.cells).toBe('4');
  stepField(db, id, 'pinion', 1);
  expect(values()?.pinion).toBeUndefined();
});

it('types and steps volts per cell, starting an empty one at 3.75 V', () => {
  const { db, id, values } = setup();

  stepField(db, id, 'volts_per_cell', 1);
  expect(values()?.volts_per_cell).toBe('3.8');
  stepField(db, id, 'volts_per_cell', -1);
  stepField(db, id, 'volts_per_cell', -1);
  expect(values()?.volts_per_cell).toBe('3.7');

  expect(saveFieldInput(db, id, 'volts_per_cell', '4.35')).toBe('4.35');
  stepField(db, id, 'volts_per_cell', 1);
  expect(values()?.volts_per_cell).toBe('4.35');

  // A typo like 37 isn't saved.
  saveFieldInput(db, id, 'volts_per_cell', '37');
  expect(values()?.volts_per_cell).toBe('4.35');
});

it('splits a car into sections', () => {
  const { db, id } = setup();

  expect(hasDetails(getCar(db, id)!)).toBe(false);
  // Volts per cell is always on the screen, so Electronics shows even on an empty car.
  expect(carSections(getCar(db, id)!, false).map((section) => section.key)).toEqual([
    'maintenance',
    'electronics',
  ]);
  expect(carSections(getCar(db, id)!, false)[1].rows).toEqual([
    { key: 'volts_per_cell', filled: false },
  ]);

  setCarField(db, id, 'pinion', '10');
  setCarField(db, id, 'spur', '20');

  const car = getCar(db, id)!;
  const rows = (editing: boolean, key: string) =>
    carSections(car, editing).find((section) => section.key === key)?.rows.map((row) => row.key);

  expect(hasDetails(car)).toBe(true);
  expect(rows(false, 'gearing')).toEqual(['pinion', 'spur']);
  expect(rows(true, 'gearing')).toEqual(['pinion', 'spur', 'trans_ratio', 'pitch', 'tire_od_mm']);
  expect(rows(false, 'performance')).toBeUndefined();
  expect(rows(true, 'performance')).toEqual(['best_speed_kmh']);
  expect(carSections(car, false)[0]).toEqual({ key: 'maintenance', title: 'Maintenance', rows: [] });
});

it('keeps notes with their lines, and out of a copied car', () => {
  const { db, id } = setup();

  setCarField(db, id, 'notes', 'Bent shock tower');
  expect(hasDetails(getCar(db, id)!)).toBe(false);
  setCarField(db, id, 'pinion', '10');
  expect(saveFieldInput(db, id, 'notes', ' Bent shock tower\n\nRuns hot on 4S \n')).toBe(
    'Bent shock tower\n\nRuns hot on 4S'
  );

  const [entry] = carTimeline(db, id);

  expect(describeEntry(db, entry)).toEqual({
    title: 'Notes',
    detail: 'Bent shock tower Runs hot on 4S',
  });
  expect(duplicateCar(db, id, 'Copy').values).toEqual({ pinion: '10' });
  expect(saveFieldInput(db, id, 'notes', 'a'.repeat(MAX_NOTES_LENGTH + 5))).toHaveLength(MAX_NOTES_LENGTH);
  expect(saveFieldInput(db, id, 'notes', '  ')).toBe('');
  expect(getCar(db, id)?.values.notes).toBeUndefined();
});
