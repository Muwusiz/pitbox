/**
 * @jest-environment node
 */
import type { Db } from './db';
import { migrate } from './migrate';
import {
  addTodo,
  carHistory,
  createCar,
  deleteCar,
  deleteTodo,
  editTodo,
  getCar,
  listCars,
  listDeletedCars,
  listTodos,
  moveCar,
  renameCar,
  resetRepoDeps,
  restoreCar,
  setRepoDeps,
  setTodoDone,
  setValue,
  undo,
  type HistoryEntry,
} from './repo';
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

function lastHistory(db: Db): HistoryEntry {
  const entries = history(db);

  return entries[entries.length - 1];
}

function names(db: Db): string[] {
  return listCars(db).map((car) => car.name);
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

describe('createCar', () => {
  it('puts every new car at the top of the garage', () => {
    const db = setup();
    const first = createCar(db, 'Slash');
    const second = createCar(db, 'Talion');
    const third = createCar(db, 'Mini-B');

    expect(names(db)).toEqual(['Mini-B', 'Talion', 'Slash']);
    expect(third.sort_order).toBeLessThan(second.sort_order);
    expect(second.sort_order).toBeLessThan(first.sort_order);
    expect(first.created_at).toBe('2026-01-01T00:00:00.000Z');
  });

  it('trims the name, rejects a blank one and records the create', () => {
    const db = setup();

    expect(() => createCar(db, '   ')).toThrow('A car needs a name.');

    const car = createCar(db, '  Slash  ');

    expect(car.name).toBe('Slash');
    expect(lastHistory(db)).toMatchObject({
      car_id: car.id,
      kind: 'create',
      target: 'car',
      target_id: car.id,
      field_key: null,
      old_value: null,
      new_value: 'Slash',
    });
    expect(getCar(db, car.id)).toEqual(car);
    expect(getCar(db, 'missing')).toBeUndefined();
  });
});

describe('setValue', () => {
  it('writes history only when the value really changes', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const afterCreate = history(db).length;

    expect(setValue(db, car.id, 'motor_kv', '2050')).toBe(true);
    expect(history(db)).toHaveLength(afterCreate + 1);
    expect(lastHistory(db)).toMatchObject({
      kind: 'edit',
      target: 'value',
      target_id: car.id,
      field_key: 'motor_kv',
      old_value: null,
      new_value: '2050',
    });

    expect(setValue(db, car.id, 'motor_kv', '2050')).toBe(false);
    expect(history(db)).toHaveLength(afterCreate + 1);

    expect(setValue(db, car.id, 'motor_kv', '2200')).toBe(true);
    expect(lastHistory(db)).toMatchObject({ old_value: '2050', new_value: '2200' });
    expect(getCar(db, car.id)!.values).toEqual({ motor_kv: '2200' });

    expect(setValue(db, car.id, 'motor', '  Velineon  ')).toBe(true);
    expect(getCar(db, car.id)!.values.motor).toBe('Velineon');
  });

  it('removes the row when the value is null or blank', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    setValue(db, car.id, 'motor', 'Velineon');
    expect(setValue(db, car.id, 'motor', '')).toBe(true);
    expect(getCar(db, car.id)!.values).toEqual({});
    expect(lastHistory(db)).toMatchObject({
      kind: 'edit',
      target: 'value',
      field_key: 'motor',
      old_value: 'Velineon',
      new_value: null,
    });

    setValue(db, car.id, 'motor', 'Velineon');
    expect(setValue(db, car.id, 'motor', null)).toBe(true);
    expect(getCar(db, car.id)!.values).toEqual({});
  });

  it('rejects unknown field keys and writes nothing', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const before = history(db).length;

    expect(() => setValue(db, car.id, 'not_a_field', 'x')).toThrow(
      'Unknown car field key: not_a_field'
    );
    expect(history(db)).toHaveLength(before);
    expect(getCar(db, car.id)!.values).toEqual({});
  });

  it('refuses to write to a car that does not exist', () => {
    const db = setup();

    expect(() => setValue(db, 'nope', 'motor', 'x')).toThrow('Car nope no longer exists.');
    expect(history(db)).toHaveLength(0);
  });
});

describe('renameCar', () => {
  it('records an edit of the name and skips a no-op', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const before = history(db).length;

    renameCar(db, car.id, 'Slash 4x4');
    expect(getCar(db, car.id)!.name).toBe('Slash 4x4');
    expect(lastHistory(db)).toMatchObject({
      kind: 'edit',
      target: 'car',
      field_key: 'name',
      old_value: 'Slash',
      new_value: 'Slash 4x4',
    });

    renameCar(db, car.id, 'Slash 4x4');
    expect(history(db)).toHaveLength(before + 1);
  });
});

describe('deleteCar and restoreCar', () => {
  it('soft deletes, lists separately and records both changes', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const other = createCar(db, 'Talion');

    deleteCar(db, car.id);

    expect(names(db)).toEqual(['Talion']);
    expect(listDeletedCars(db).map((entry) => entry.id)).toEqual([car.id]);
    expect(lastHistory(db)).toMatchObject({
      kind: 'delete',
      target: 'car',
      target_id: car.id,
      old_value: null,
    });
    expect(getCar(db, car.id)!.deleted_at).not.toBeNull();

    restoreCar(db, car.id);

    expect(names(db)).toEqual(['Talion', 'Slash']);
    expect(listDeletedCars(db)).toHaveLength(0);
    expect(getCar(db, car.id)!.deleted_at).toBeNull();
    expect(lastHistory(db)).toMatchObject({
      kind: 'restore',
      target: 'car',
      target_id: car.id,
      new_value: null,
    });
    expect(getCar(db, other.id)!.deleted_at).toBeNull();
  });

  it('keeps deleted cars and their values for restore and history', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    setValue(db, car.id, 'motor', 'Velineon');
    deleteCar(db, car.id);

    expect(getCar(db, car.id)!.values).toEqual({ motor: 'Velineon' });
    expect(listDeletedCars(db)[0].values).toEqual({ motor: 'Velineon' });
    expect(carHistory(db, car.id).map((entry) => entry.kind)).toEqual([
      'delete',
      'edit',
      'create',
    ]);
  });
});

describe('moveCar', () => {
  it('moves a car before another one and to the end', () => {
    const db = setup();
    const a = createCar(db, 'A');
    const b = createCar(db, 'B');
    const c = createCar(db, 'C');

    expect(names(db)).toEqual(['C', 'B', 'A']);

    const moved = moveCar(db, a.id, c.id);

    expect(names(db)).toEqual(['A', 'C', 'B']);
    expect(moved.sort_order).toBeLessThan(c.sort_order);
    expect(lastHistory(db)).toMatchObject({
      kind: 'reorder',
      target: 'car',
      target_id: a.id,
      field_key: 'sort_order',
      old_value: '-1',
      new_value: String(moved.sort_order),
    });

    moveCar(db, a.id, null);

    expect(names(db)).toEqual(['C', 'B', 'A']);
    expect(lastHistory(db)).toMatchObject({ kind: 'reorder', target_id: a.id, new_value: '-1' });
    expect(getCar(db, b.id)!.sort_order).toBe(-2);
  });

  it('writes no history when the order does not change', () => {
    const db = setup();
    createCar(db, 'A');
    const b = createCar(db, 'B');
    const c = createCar(db, 'C');
    const before = history(db).length;

    moveCar(db, c.id, b.id);

    expect(history(db)).toHaveLength(before);
    expect(names(db)).toEqual(['C', 'B', 'A']);
  });

  it('rejects a target that is not in the garage and moving onto itself', () => {
    const db = setup();
    const a = createCar(db, 'A');

    expect(() => moveCar(db, a.id, a.id)).toThrow('A car cannot be moved before itself.');
    expect(() => moveCar(db, a.id, 'missing')).toThrow(
      'Cannot move car: missing was not found in the garage.'
    );
  });
});

describe('maintenance', () => {
  it('adds, edits, ticks and deletes to-dos with history', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const first = addTodo(db, car.id, '  Grease the diff  ');

    expect(first).toMatchObject({ text: 'Grease the diff', done: false, done_at: null });
    expect(lastHistory(db)).toMatchObject({
      kind: 'create',
      target: 'maintenance',
      target_id: first.id,
      new_value: 'Grease the diff',
    });

    editTodo(db, first.id, 'Grease the centre diff');
    expect(lastHistory(db)).toMatchObject({
      kind: 'edit',
      target: 'maintenance',
      field_key: 'text',
      old_value: 'Grease the diff',
      new_value: 'Grease the centre diff',
    });

    const done = setTodoDone(db, first.id, true);

    expect(done.done).toBe(true);
    expect(done.done_at).not.toBeNull();
    expect(lastHistory(db)).toMatchObject({
      kind: 'edit',
      target: 'maintenance',
      field_key: 'done',
      old_value: '0',
      new_value: '1',
    });

    const undone = setTodoDone(db, first.id, false);

    expect(undone.done).toBe(false);
    expect(undone.done_at).toBeNull();

    deleteTodo(db, first.id);

    expect(listTodos(db, car.id)).toHaveLength(0);
    expect(lastHistory(db)).toMatchObject({ kind: 'delete', target: 'maintenance' });
    expect(() => addTodo(db, car.id, '   ')).toThrow('A to-do item needs some text.');
  });

  it('lists open items first by created date, then done ones', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const a = addTodo(db, car.id, 'A');
    const b = addTodo(db, car.id, 'B');
    const c = addTodo(db, car.id, 'C');

    setTodoDone(db, b.id, true);

    expect(listTodos(db, car.id).map((todo) => todo.text)).toEqual(['A', 'C', 'B']);

    deleteTodo(db, c.id);

    expect(listTodos(db, car.id).map((todo) => todo.text)).toEqual(['A', 'B']);
    expect(listTodos(db, car.id)[0].id).toBe(a.id);
  });
});

describe('carHistory', () => {
  it('returns entries newest first', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    setValue(db, car.id, 'motor', 'Velineon');
    renameCar(db, car.id, 'Slash 4x4');

    expect(carHistory(db, car.id).map((entry) => entry.kind)).toEqual([
      'edit',
      'edit',
      'create',
    ]);
    expect(carHistory(db, car.id)[0].field_key).toBe('name');
    expect(carHistory(db, car.id)[2].new_value).toBe('Slash');
  });
});

describe('undo', () => {
  it('undoes a field edit and then redoes it when the undo is undone', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    setValue(db, car.id, 'motor', 'Velineon');
    setValue(db, car.id, 'motor', 'Castle 1410');
    const edit = lastHistory(db);

    const undoEntry = undo(db, edit.id);

    expect(getCar(db, car.id)!.values.motor).toBe('Velineon');
    expect(undoEntry).toMatchObject({
      kind: 'undo',
      target: 'value',
      field_key: 'motor',
      old_value: 'Castle 1410',
      new_value: 'Velineon',
      undoes_id: edit.id,
    });

    const redo = undo(db, undoEntry.id);

    expect(getCar(db, car.id)!.values.motor).toBe('Castle 1410');
    expect(redo).toMatchObject({
      kind: 'undo',
      field_key: 'motor',
      old_value: 'Velineon',
      new_value: 'Castle 1410',
      undoes_id: undoEntry.id,
    });
  });

  it('undoes a rename', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    renameCar(db, car.id, 'Slash 4x4');

    const entry = undo(db, lastHistory(db).id);

    expect(getCar(db, car.id)!.name).toBe('Slash');
    expect(entry).toMatchObject({ kind: 'undo', target: 'car', field_key: 'name' });
  });

  it('undoes a create by deleting the car, and redoes it', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const create = lastHistory(db);

    undo(db, create.id);

    expect(listCars(db)).toHaveLength(0);
    expect(listDeletedCars(db).map((entry) => entry.id)).toEqual([car.id]);

    undo(db, lastHistory(db).id);

    expect(names(db)).toEqual(['Slash']);
    expect(listDeletedCars(db)).toHaveLength(0);
  });

  it('undoes a delete and a restore', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    deleteCar(db, car.id);
    undo(db, lastHistory(db).id);
    expect(names(db)).toEqual(['Slash']);

    restoreCar(db, car.id);
    undo(db, lastHistory(db).id);
    expect(listCars(db)).toHaveLength(0);
    expect(listDeletedCars(db).map((entry) => entry.id)).toEqual([car.id]);
  });

  it('undoes a reorder', () => {
    const db = setup();
    const a = createCar(db, 'A');
    const b = createCar(db, 'B');
    const c = createCar(db, 'C');

    moveCar(db, a.id, c.id);
    expect(names(db)).toEqual(['A', 'C', 'B']);

    undo(db, lastHistory(db).id);

    expect(names(db)).toEqual(['C', 'B', 'A']);
    expect(getCar(db, a.id)!.sort_order).toBe(-1);
    expect(getCar(db, b.id)!.sort_order).toBe(-2);
  });

  it('undoes to-do creates, edits, done ticks and deletes', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const todo = addTodo(db, car.id, 'Grease the diff');
    const create = lastHistory(db);

    undo(db, create.id);
    expect(listTodos(db, car.id)).toHaveLength(0);

    undo(db, lastHistory(db).id);
    expect(listTodos(db, car.id).map((item) => item.text)).toEqual(['Grease the diff']);

    editTodo(db, todo.id, 'Grease the centre diff');
    undo(db, lastHistory(db).id);
    expect(listTodos(db, car.id)[0].text).toBe('Grease the diff');

    setTodoDone(db, todo.id, true);
    undo(db, lastHistory(db).id);
    expect(listTodos(db, car.id)[0].done).toBe(false);
    expect(listTodos(db, car.id)[0].done_at).toBeNull();

    undo(db, lastHistory(db).id);
    expect(listTodos(db, car.id)[0].done).toBe(true);

    deleteTodo(db, todo.id);
    undo(db, lastHistory(db).id);
    expect(listTodos(db, car.id).map((item) => item.text)).toEqual(['Grease the diff']);
  });

  it('keeps every entry: history only ever grows', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    setValue(db, car.id, 'motor', 'Velineon');
    const edit = lastHistory(db);
    const undoEntry = undo(db, edit.id);
    undo(db, undoEntry.id);

    expect(history(db).map((entry) => entry.kind)).toEqual([
      'create',
      'edit',
      'undo',
      'undo',
    ]);
    expect(history(db)[2].undoes_id).toBe(edit.id);
    expect(history(db)[3].undoes_id).toBe(undoEntry.id);
  });

  it('throws a clear error when the entry or its target no longer exists', () => {
    const db = setup();
    const car = createCar(db, 'Slash');
    const todo = addTodo(db, car.id, 'Grease the diff');
    const create = lastHistory(db);

    expect(() => undo(db, 'missing')).toThrow(
      'Cannot undo: history entry missing does not exist.'
    );

    db.run('DELETE FROM maintenance WHERE id = ?', [todo.id]);
    const before = history(db).length;

    expect(() => undo(db, create.id)).toThrow(
      `Cannot undo: maintenance item ${todo.id} no longer exists.`
    );
    expect(history(db)).toHaveLength(before);
  });
});

describe('transactions', () => {
  it('does not keep a car when its history row fails', () => {
    const db = setup();
    let calls = 0;

    setRepoDeps({
      uuid: () => {
        calls += 1;

        if (calls === 2) {
          throw new Error('history id failure');
        }

        return `car-id-${calls}`;
      },
    });

    expect(() => createCar(db, 'Slash')).toThrow('history id failure');
    expect(db.all<{ id: string }>('SELECT id FROM cars')).toHaveLength(0);
    expect(history(db)).toHaveLength(0);
  });

  it('does not keep a value when its history row fails', () => {
    const db = setup();
    const car = createCar(db, 'Slash');

    setRepoDeps({
      uuid: () => {
        throw new Error('history id failure');
      },
    });

    expect(() => setValue(db, car.id, 'motor', 'Velineon')).toThrow('history id failure');
    expect(getCar(db, car.id)!.values).toEqual({});
    expect(carHistory(db, car.id).map((entry) => entry.target)).toEqual(['car']);
  });
});
