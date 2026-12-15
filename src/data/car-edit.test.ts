/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';

import { saveFieldInput, setCarField, stepField } from './car-edit';
import { carSections, isEmptyRow } from './car-sections';
import { todayDateString } from './edit';
import { migrate } from './migrate';
import { createCar, deleteCar, getCar, resetRepoDeps, setRepoDeps } from './repo';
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
    saveFieldInput(db, id, 'best_speed_kmh', '60');
    expect(values()?.best_speed_date).toBe('2026-05-01');

    saveFieldInput(db, id, 'best_speed_kmh', '');
    expect(values()).toEqual({});
  });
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

it('splits a car into sections', () => {
  const { db, id } = setup();

  setCarField(db, id, 'pinion', '10');
  setCarField(db, id, 'spur', '20');

  const sections = carSections(getCar(db, id)!);
  const gearing = sections.find((section) => section.key === 'gearing');
  const performance = sections.find((section) => section.key === 'performance');

  expect(gearing?.rows.filter((row) => !isEmptyRow(row)).map((row) => row.key)).toEqual(['pinion', 'spur']);
  expect(gearing?.hasEmpty).toBe(true);
  expect(performance?.rows.map((row) => row.key)).toEqual(['best_speed_kmh']);
  expect(sections.at(-1)).toEqual({ key: 'maintenance', title: 'Maintenance', rows: [], hasEmpty: false });
});
