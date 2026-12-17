/**
 * @jest-environment node
 */
import { applyBackup, buildBackup, parseBackup } from './backup';
import { saveFieldInput } from './car-edit';
import { copySources, copyValueText } from './copy';
import {
  addCustomField,
  allCustomFields,
  createCustomField,
  customFieldProblem,
  deleteCustomField,
} from './custom-fields';
import type { Db } from './db';
import { fieldLabel, formatFieldValue } from './display';
import { unitForField } from './edit';
import { customId, type CustomKey } from './fields';
import { carTimeline, describeEntry } from './history';
import { migrate } from './migrate';
import {
  addTodo,
  createCar,
  deleteCar,
  duplicateCar,
  getCar,
  listCars,
  listOpenTodos,
  listTodos,
  moveTodo,
  resetRepoDeps,
  setRepoDeps,
  setTodoDone,
  setValue,
  undo,
} from './repo';
import { applySettings, readSettings } from './settings';
import { openTestDb } from './test-db';

let db: Db;

function open(): Db {
  const next = openTestDb();

  migrate(next);

  return next;
}

beforeEach(() => {
  let ids = 0;

  setRepoDeps({ uuid: () => `id-${(ids += 1)}` });
  db = open();
});

afterEach(() => {
  resetRepoDeps();
  applySettings(readSettings(open()));
});

function shockOil(): CustomKey {
  const { carLayout } = readSettings(db);
  const key = addCustomField(db, { name: 'Shock oil', unit: 'wt' }, carLayout, 'electronics', 'Electronics');

  applySettings(readSettings(db));

  return key;
}

describe('custom values', () => {
  it('shows with its name and unit on every car', () => {
    const car = createCar(db, 'Kraton');
    const other = createCar(db, 'Slash');
    const key = shockOil();

    expect(
      readSettings(db).carLayout.find((section) => section.key === 'electronics')?.items.at(-1)
    ).toBe(key);
    expect(saveFieldInput(db, car.id, key, ' 35 ')).toBe('35');
    expect(fieldLabel(key)).toBe('Shock oil');
    expect(unitForField(key)).toBe('wt');
    expect(formatFieldValue(key, '35')).toEqual({ value: '35', unit: 'wt' });

    const sources = copySources(listCars(db), other.id, key);

    expect(sources).toMatchObject([{ carName: 'Kraton', value: '35' }]);
    expect(copyValueText(db, key, '35')).toBe('35 wt');

    const [entry] = carTimeline(db, car.id);

    expect(describeEntry(db, entry)).toEqual({ title: 'Shock oil', detail: 'none → 35 wt' });
    undo(db, entry.id);
    expect(getCar(db, car.id)?.values[key]).toBeUndefined();
  });

  it('refuses a name that is taken, and values nobody added', () => {
    const car = createCar(db, 'Kraton');

    shockOil();
    expect(customFieldProblem(db, { name: ' shock OIL', unit: '' })).toBe('shock OIL is already a value.');
    expect(() => createCustomField(db, { name: 'Shock oil', unit: 'cSt' }, null)).toThrow();
    expect(() => createCustomField(db, { name: ' ', unit: '' }, null)).toThrow();
    expect(() => setValue(db, car.id, 'field-nope', '1')).toThrow();
  });

  it('leaves the layout when deleted, and history keeps its name', () => {
    const car = createCar(db, 'Kraton');
    const key = shockOil();

    setValue(db, car.id, key, '35');
    deleteCustomField(db, customId(key));
    applySettings(readSettings(db));

    expect(readSettings(db).carLayout.flatMap((section) => section.items)).not.toContain(key);
    expect(describeEntry(db, carTimeline(db, car.id)[0]).title).toBe('Shock oil');
  });

  it('goes through an export, on replace and on merge', () => {
    const car = createCar(db, 'Kraton');
    const key = shockOil();

    setValue(db, car.id, key, '35');

    const backup = parseBackup(JSON.stringify(buildBackup(db, () => null)));
    const fresh = open();

    applyBackup(fresh, backup, 'replace', () => {});
    expect(allCustomFields(fresh)).toEqual(allCustomFields(db));
    expect(getCar(fresh, car.id)?.values[key]).toBe('35');

    const mine = open();
    const mineKey = createCustomField(mine, { name: 'Shock oil', unit: 'wt' }, null);

    applyBackup(mine, backup, 'merge', () => {});
    applyBackup(mine, backup, 'merge', () => {});
    expect(allCustomFields(mine)).toHaveLength(1);
    expect(getCar(mine, car.id)?.values[mineKey]).toBe('35');
  });

  it('reads exports from before custom values', () => {
    const backup = JSON.parse(JSON.stringify(buildBackup(db, () => null)));

    delete backup.tables.custom_fields;
    backup.schemaVersion = 4;
    expect(parseBackup(JSON.stringify(backup)).tables.custom_fields).toEqual([]);
  });
});

describe('duplicateCar', () => {
  it('copies values, but not the best speed or the to-dos', () => {
    const car = createCar(db, 'Kraton');
    const key = shockOil();

    setValue(db, car.id, key, '35');
    setValue(db, car.id, 'pinion', '17');
    setValue(db, car.id, 'best_speed_kmh', '90');
    setValue(db, car.id, 'best_speed_date', '2026-12-01');
    addTodo(db, car.id, 'Change oil');

    const copy = duplicateCar(db, car.id, 'Kraton 2');

    expect(copy.name).toBe('Kraton 2');
    expect(copy.values).toEqual({ [key]: '35', pinion: '17' });
    expect(listOpenTodos(db).map((group) => group.car.name)).toEqual(['Kraton']);
    expect(listCars(db).map((item) => item.name)).toEqual(['Kraton 2', 'Kraton']);
  });
});

describe('listOpenTodos', () => {
  it('lists cars with open to-dos in garage order, keeping ones just ticked', () => {
    const first = createCar(db, 'First');
    const second = createCar(db, 'Second');
    const gone = createCar(db, 'Gone');
    const a = addTodo(db, first.id, 'a');

    const b = addTodo(db, second.id, 'b');

    addTodo(db, second.id, 'c');
    addTodo(db, gone.id, 'd');
    deleteCar(db, gone.id);
    setTodoDone(db, a.id, true);

    const show = (keep?: Set<string>) =>
      listOpenTodos(db, keep).map(({ car, todos }) => `${car.name}: ${todos.map((todo) => todo.text)}`);

    expect(show()).toEqual(['Second: b,c']);
    expect(show(new Set([a.id]))).toEqual(['Second: b,c', 'First: a']);

    setTodoDone(db, b.id, true);
    expect(show()).toEqual(['Second: b,c']);
  });
});

describe('moveTodo', () => {
  it('puts a to-do anywhere, in both lists, with new ones last', () => {
    const car = createCar(db, 'Kraton');
    const [a, b, c] = ['a', 'b', 'c'].map((text) => addTodo(db, car.id, text));
    const show = () => listTodos(db, car.id).map((todo) => todo.text).join('');

    moveTodo(db, c.id, a.id);
    expect(show()).toBe('cab');
    moveTodo(db, c.id, b.id);
    expect(show()).toBe('acb');
    moveTodo(db, a.id, null);
    expect(show()).toBe('cba');
    expect(listOpenTodos(db)[0].todos.map((todo) => todo.text).join('')).toBe('cba');

    setTodoDone(db, b.id, true);
    expect(show()).toBe('cab');
    expect(() => moveTodo(db, a.id, b.id)).toThrow('same list');
    setTodoDone(db, b.id, false);
    expect(show()).toBe('cba');
  });

  it('always finds room, also between to-dos added at the same moment', () => {
    setRepoDeps({ now: () => '2026-12-16T00:00:00.000Z' });

    const car = createCar(db, 'Kraton');
    let order = Array.from({ length: 6 }, (_, i) => addTodo(db, car.id, `${i}`));

    order = listTodos(db, car.id);

    for (let i = 0; i < 300; i += 1) {
      const from = (i * 7) % 6;
      const others = order.filter((_, index) => index !== from);
      const to = i % 3 === 0 ? 2 : (i * 5) % 6;

      moveTodo(db, order[from].id, others[to]?.id ?? null);
      others.splice(to, 0, order[from]);
      order = others;
      expect(listTodos(db, car.id).map((todo) => todo.id)).toEqual(order.map((todo) => todo.id));
    }
  });
});
