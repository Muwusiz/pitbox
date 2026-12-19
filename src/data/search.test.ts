/**
 * @jest-environment node
 */
import { randomUUID } from 'node:crypto';

import { setCarField } from './car-edit';
import { addEsc } from './escs';
import { sortCars } from './garage-sort';
import { migrate } from './migrate';
import {
  addTodo,
  createCar,
  listCars,
  resetRepoDeps,
  setRepoDeps,
} from './repo';
import { searchGarage } from './search';
import { addServo } from './servos';
import { openTestDb } from './test-db';

beforeEach(() => setRepoDeps({ uuid: () => randomUUID() }));
afterEach(() => resetRepoDeps());

/** Slash: 3S, 2400 kV, 29.4 mph. Kraton: 8S, 1100 kV. Bandit: empty. */
function setup() {
  const db = openTestDb();

  migrate(db);

  const bandit = createCar(db, 'Bandit');
  const kraton = createCar(db, 'Arrma Kraton 8S');
  const slash = createCar(db, 'Slash 4x4');
  const servo = addServo(db, {
    brand: 'Savöx',
    model: 'SB-2290SG',
    size: 'Standard',
    ratings: [{ voltage: 8.4, speed_s60: 0.1, torque_kgcm: 70 }],
  });
  const esc = addEsc(db, { brand: 'Castle Creations', model: 'Mamba X' });
  const fill = (carId: string, values: Record<string, string>) => {
    for (const [key, value] of Object.entries(values)) {
      setCarField(db, carId, key as 'motor', value);
    }
  };

  fill(slash.id, {
    motor: 'Castle 1410',
    motor_kv: '2400',
    cells: '3',
    pinion: '13',
    spur: '54',
    trans_ratio: '2.85',
    tire_od_mm: '110',
    pitch: 'Mod 1',
    esc_id: esc.id,
    weight_g: '2500',
    best_speed_kmh: '40',
  });
  fill(kraton.id, {
    motor: 'Hobbywing 5687',
    motor_kv: '1100',
    cells: '8',
    pinion: '17',
    pitch: 'Mod 1.5',
    servo_id: servo.id,
    best_speed_kmh: '120',
    notes: 'Bought used. The rear diff leaks a little after every hard run on gravel, keep an eye on it.',
  });
  addTodo(db, kraton.id, 'Rebuild diffs');

  const find = (query: string) => searchGarage(db, listCars(db), query);
  const names = (query: string) => find(query).cars.map(({ car }) => car.name.split(' ')[0]);

  return { db, bandit, find, names };
}

it('finds the cars with a servo, and the servo itself', () => {
  const { find } = setup();

  for (const query of ['savox', 'SB-2290', 'sb2290', 'Savöx standard']) {
    const { cars, parts } = find(query);

    expect(cars).toHaveLength(1);
    expect(cars[0].reasons[0]).toBe('Steering servo: Savöx SB-2290SG, Standard');
    expect(parts.map((part) => part.label)).toEqual(['Savöx SB-2290SG']);
  }
});

it.each([
  // Words, anywhere on the car.
  ['slash', ['Slash']],
  ['castle', ['Slash']],
  ['castle 5687', []],
  ['rebuild', ['Kraton']],
  ['gravel', ['Kraton']],
  // Values.
  ['3s', ['Slash']],
  ['8s', ['Arrma']],
  ['2400 kv', ['Slash']],
  ['under 2000kv', ['Arrma']],
  ['2400', ['Slash']],
  ['240', ['Slash']],
  ['mod 1', ['Slash']],
  ['mod 1.5', ['Arrma']],
  ['17t', ['Arrma']],
  ['pinion 13', ['Slash']],
  ['17 pinion', ['Arrma']],
  ['over 60 mph', ['Arrma']],
  ['60+ mph', ['Arrma']],
  ['faster than 60', ['Arrma']],
  ['20-30 mph', ['Slash']],
  ['29 mph', ['Slash']],
  ['29.4 mph', ['Slash']],
  ['weight 5.5', ['Slash']],
  ['over 5 lb', ['Slash']],
  ['4.3 in', ['Slash']],
  ['over 20 v', ['Arrma']],
  ['over 900 oz-in', ['Arrma']],
  // Together.
  ['castle 3s', ['Slash']],
  ['8s over 100 mph', []],
  // Has and hasn't.
  ['no servo', ['Slash', 'Bandit']],
  ['no motor', ['Bandit']],
  ['has notes', ['Arrma']],
  ['to-dos', ['Arrma']],
  ['nothing here', []],
])('finds "%s"', (query, expected) => {
  const wanted = expected.map((name) => (name === 'Kraton' ? 'Arrma' : name));

  expect(setup().names(query).sort()).toEqual([...wanted].sort());
});

it('says what it found, and shortens long notes around it', () => {
  const { find } = setup();

  expect(find('over 60 mph').cars[0].reasons).toEqual(['Best measured speed: 74.6 mph']);
  expect(find('gravel').cars[0].reasons[0]).toMatch(/^Notes: ….*gravel/);
  expect(find('slash').cars[0].reasons).toEqual([]);
});

it('finds library parts no car uses', () => {
  const { find } = setup();

  expect(find('mamba').parts).toMatchObject([{ kind: 'esc', label: 'Castle Creations Mamba X' }]);
  expect(find('over 900 oz-in').parts).toHaveLength(1);
  expect(find('no servo').parts).toEqual([]);
});

it('returns everything for an empty search', () => {
  const { find } = setup();

  expect(find('  ').cars).toHaveLength(3);
  expect(find('  ').parts).toEqual([]);
});

it('sorts the garage, with cars missing the value last', () => {
  const { db } = setup();
  const sorted = (sort: Parameters<typeof sortCars>[1]) =>
    sortCars(listCars(db), sort, (id) => (listCars(db).find((car) => car.id === id)?.values.notes ? 1 : 0))
      .map((car) => car.name.split(' ')[0]);

  expect(sorted('own')).toEqual(['Slash', 'Arrma', 'Bandit']);
  expect(sorted('name')).toEqual(['Arrma', 'Bandit', 'Slash']);
  expect(sorted('top_speed')).toEqual(['Slash', 'Arrma', 'Bandit']);
  expect(sorted('best_speed')).toEqual(['Arrma', 'Slash', 'Bandit']);
  expect(sorted('todos')).toEqual(['Arrma', 'Slash', 'Bandit']);
});
