/**
 * Repository functions for cars, per-field values, garage order and maintenance
 * items.
 *
 * Every function takes the database as its first argument, so there is no global
 * state and tests can use a plain in-memory database. Each change is written in
 * the same transaction as its history row: either both land or neither does.
 *
 * History is append-only. `undo` never removes or edits a history row; it
 * applies the inverse as a new row of kind `undo`.
 */
import { randomUUID } from 'expo-crypto';
import type { Db } from './db';
import { customId, isCustomKey, isFieldKey, parseNumber } from './fields';

export type HistoryKind = 'create' | 'edit' | 'delete' | 'restore' | 'reorder' | 'undo' | 'purge';

export type HistoryTarget = 'car' | 'value' | 'maintenance' | 'photo' | 'servo' | 'esc' | 'field';

export interface Car {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
  deleted_at: string | null;
}

export interface CarWithValues extends Car {
  values: Record<string, string>;
}

export interface Todo {
  id: string;
  car_id: string;
  text: string;
  done: boolean;
  /** Where it goes in the car's list, lowest first. */
  position: number;
  created_at: string;
  done_at: string | null;
  deleted_at: string | null;
}

export interface HistoryEntry {
  id: string;
  car_id: string | null;
  kind: HistoryKind;
  target: HistoryTarget;
  target_id: string | null;
  field_key: string | null;
  old_value: string | null;
  new_value: string | null;
  undoes_id: string | null;
  changed_at: string;
  /** Who made the change, in a shared garage. */
  author: string | null;
  /** JSON with the position of a new car or photo. */
  detail: string | null;
}

export interface RepoDeps {
  now: () => string;
  uuid: () => string;
}

/**
 * The clock for changes. It never repeats and never runs behind a change this
 * phone has seen, so in a shared garage a new edit is always the newest one.
 */
export class ChangeClock {
  private offset = 0;
  private last = 0;

  constructor(private readonly deviceNow: () => number = Date.now) {}

  now(): string {
    this.last = Math.max(this.deviceNow() + this.offset, this.last + 1);

    return new Date(this.last).toISOString();
  }

  /** Stay ahead of a change made on another phone. */
  saw(at: string): void {
    this.last = Math.max(this.last, Date.parse(at) || 0);
  }

  /** Follow the server's clock, in case this phone's clock is wrong. */
  follow(serverNow: number): void {
    this.offset = serverNow - this.deviceNow();
    this.last = Math.min(this.last, serverNow);
  }
}

let clock = new ChangeClock();

export function changeClock(): ChangeClock {
  return clock;
}

/** Tests with several phones in one process give each its own clock. */
export function setChangeClock(next: ChangeClock): void {
  clock = next;
}

function defaultDeps(): RepoDeps {
  return {
    now: () => clock.now(),
    uuid: () => randomUUID(),
  };
}

let deps: RepoDeps = defaultDeps();

/** Override the clock and id source (tests use this to be deterministic). */
export function setRepoDeps(next: Partial<RepoDeps>): void {
  deps = { ...deps, ...next };
}

export function resetRepoDeps(): void {
  deps = defaultDeps();
}

/** The clock and id source shared with other data modules (for example photos). */
export function getRepoDeps(): RepoDeps {
  return deps;
}

/* -------------------------------------------------------------------------- */
/* Row types                                                                  */
/* -------------------------------------------------------------------------- */

interface TodoRow {
  id: string;
  car_id: string;
  text: string;
  done: number;
  position: number | null;
  created_at: string;
  done_at: string | null;
  deleted_at: string | null;
}

const CAR_COLUMNS = 'id, name, sort_order, created_at, deleted_at';
const TODO_COLUMNS = 'id, car_id, text, done, position, created_at, done_at, deleted_at';
export const HISTORY_COLUMNS =
  'id, car_id, kind, target, target_id, field_key, old_value, new_value, undoes_id, changed_at, author, detail';

function toTodo(row: TodoRow): Todo {
  return { ...row, done: row.done === 1, position: todoPosition(row) };
}

/** Counted from here, so positions keep enough decimals to go between two others. */
const POSITION_START = Date.UTC(2026, 0, 1);

/** To-dos from before they could be moved go by when they were added. */
function todoPosition(row: Pick<TodoRow, 'position' | 'created_at'>): number {
  return row.position ?? Date.parse(row.created_at) - POSITION_START;
}

function byPosition(a: Todo, b: Todo): number {
  return (
    a.position - b.position ||
    Number(a.created_at > b.created_at) - Number(a.created_at < b.created_at) ||
    Number(a.id > b.id) - Number(a.id < b.id)
  );
}

/* -------------------------------------------------------------------------- */
/* Cars                                                                       */
/* -------------------------------------------------------------------------- */

export function createCar(db: Db, name: string): CarWithValues {
  const trimmed = requireName(name);

  return db.transaction(() => {
    const row = db.get<{ smallest: number | null }>('SELECT MIN(sort_order) AS smallest FROM cars');
    const sortOrder = (row?.smallest ?? 0) - 1;
    const id = deps.uuid();
    const at = deps.now();

    db.run('INSERT INTO cars (id, name, sort_order, created_at) VALUES (?, ?, ?, ?)', [
      id,
      trimmed,
      sortOrder,
      at,
    ]);

    recordHistory(db, {
      car_id: id,
      kind: 'create',
      target: 'car',
      target_id: id,
      field_key: null,
      old_value: null,
      new_value: trimmed,
      changed_at: at,
      detail: JSON.stringify({ sort_order: sortOrder }),
    });

    return requireCarWithValues(db, id);
  });
}

export function renameCar(db: Db, carId: string, name: string): CarWithValues {
  const next = requireName(name);

  return db.transaction(() => {
    const car = requireCar(db, carId);

    if (car.name === next) {
      return requireCarWithValues(db, carId);
    }

    const at = deps.now();

    db.run('UPDATE cars SET name = ? WHERE id = ?', [next, carId]);

    recordHistory(db, {
      car_id: carId,
      kind: 'edit',
      target: 'car',
      target_id: carId,
      field_key: 'name',
      old_value: car.name,
      new_value: next,
      changed_at: at,
    });

    return requireCarWithValues(db, carId);
  });
}

export function deleteCar(db: Db, carId: string): CarWithValues {
  return db.transaction(() => {
    const car = requireCar(db, carId);

    if (car.deleted_at !== null) {
      return requireCarWithValues(db, carId);
    }

    const at = deps.now();

    db.run('UPDATE cars SET deleted_at = ? WHERE id = ?', [at, carId]);

    recordHistory(db, {
      car_id: carId,
      kind: 'delete',
      target: 'car',
      target_id: carId,
      field_key: null,
      old_value: null,
      new_value: at,
      changed_at: at,
    });

    return requireCarWithValues(db, carId);
  });
}

export function restoreCar(db: Db, carId: string): CarWithValues {
  return db.transaction(() => {
    const car = requireCar(db, carId);

    if (car.deleted_at === null) {
      return requireCarWithValues(db, carId);
    }

    const at = deps.now();

    db.run('UPDATE cars SET deleted_at = NULL WHERE id = ?', [carId]);

    recordHistory(db, {
      car_id: carId,
      kind: 'restore',
      target: 'car',
      target_id: carId,
      field_key: null,
      old_value: car.deleted_at,
      new_value: null,
      changed_at: at,
    });

    return requireCarWithValues(db, carId);
  });
}

/**
 * Put `carId` immediately before `beforeCarId`, or at the end of the garage
 * when `beforeCarId` is null. Only the moved car's `sort_order` changes.
 */
export function moveCar(db: Db, carId: string, beforeCarId: string | null): CarWithValues {
  return db.transaction(() => {
    const car = requireCar(db, carId);

    if (beforeCarId === carId) {
      throw new Error('A car cannot be moved before itself.');
    }

    const active = db.all<Car>(
      `SELECT ${CAR_COLUMNS} FROM cars WHERE deleted_at IS NULL
       ORDER BY sort_order ASC, created_at ASC, id ASC`
    );
    const others = active.filter((candidate) => candidate.id !== carId);

    let index: number;

    if (beforeCarId === null) {
      index = others.length;
    } else {
      index = others.findIndex((candidate) => candidate.id === beforeCarId);

      if (index === -1) {
        throw new Error(`Cannot move car: ${beforeCarId} was not found in the garage.`);
      }
    }

    const previous = others[index - 1];
    const next = others[index];
    let sortOrder: number;

    if (previous && next) {
      sortOrder = (previous.sort_order + next.sort_order) / 2;
    } else if (previous) {
      sortOrder = previous.sort_order + 1;
    } else if (next) {
      sortOrder = next.sort_order - 1;
    } else {
      sortOrder = 0;
    }

    if (sortOrder === car.sort_order) {
      return requireCarWithValues(db, carId);
    }

    const at = deps.now();

    db.run('UPDATE cars SET sort_order = ? WHERE id = ?', [sortOrder, carId]);

    recordHistory(db, {
      car_id: carId,
      kind: 'reorder',
      target: 'car',
      target_id: carId,
      field_key: 'sort_order',
      old_value: String(car.sort_order),
      new_value: String(sortOrder),
      changed_at: at,
    });

    return requireCarWithValues(db, carId);
  });
}

export function getCar(db: Db, carId: string): CarWithValues | undefined {
  const car = db.get<Car>(`SELECT ${CAR_COLUMNS} FROM cars WHERE id = ?`, [carId]);

  return car ? { ...car, values: valuesForCar(db, carId) } : undefined;
}

export function listCars(db: Db): CarWithValues[] {
  const cars = db.all<Car>(
    `SELECT ${CAR_COLUMNS} FROM cars WHERE deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC, id ASC`
  );

  return attachValues(db, cars);
}

export function listDeletedCars(db: Db): CarWithValues[] {
  const cars = db.all<Car>(
    `SELECT ${CAR_COLUMNS} FROM cars WHERE deleted_at IS NOT NULL
     ORDER BY deleted_at DESC, id ASC`
  );

  return attachValues(db, cars);
}

function attachValues(db: Db, cars: Car[]): CarWithValues[] {
  const rows = db.all<{ car_id: string; field_key: string; value: string }>(
    'SELECT car_id, field_key, value FROM car_values ORDER BY car_id ASC, field_key ASC'
  );
  const byCar = new Map<string, Record<string, string>>();

  for (const row of rows) {
    const values = byCar.get(row.car_id) ?? {};

    values[row.field_key] = row.value;
    byCar.set(row.car_id, values);
  }

  return cars.map((car) => ({ ...car, values: byCar.get(car.id) ?? {} }));
}

function valuesForCar(db: Db, carId: string): Record<string, string> {
  const rows = db.all<{ field_key: string; value: string }>(
    'SELECT field_key, value FROM car_values WHERE car_id = ? ORDER BY field_key ASC',
    [carId]
  );
  const values: Record<string, string> = {};

  for (const row of rows) {
    values[row.field_key] = row.value;
  }

  return values;
}

function requireCar(db: Db, carId: string): Car {
  const car = db.get<Car>(`SELECT ${CAR_COLUMNS} FROM cars WHERE id = ?`, [carId]);

  if (!car) {
    throw new Error(`Car ${carId} no longer exists.`);
  }

  return car;
}

function requireCarWithValues(db: Db, carId: string): CarWithValues {
  const car = db.get<Car>(`SELECT ${CAR_COLUMNS} FROM cars WHERE id = ?`, [carId]);

  if (!car) {
    throw new Error(`Car ${carId} no longer exists.`);
  }

  return { ...car, values: valuesForCar(db, carId) };
}

function requireName(name: string): string {
  const trimmed = name.trim();

  if (trimmed === '') {
    throw new Error('A car needs a name.');
  }

  return trimmed;
}

/* -------------------------------------------------------------------------- */
/* Field values                                                               */
/* -------------------------------------------------------------------------- */

/** Whether a car can have a value for this key. */
function knowsField(db: Db, fieldKey: string): boolean {
  return isCustomKey(fieldKey)
    ? db.get('SELECT 1 FROM custom_fields WHERE id = ?', [customId(fieldKey)]) !== undefined
    : isFieldKey(fieldKey);
}

/** What belongs to one car, so a copy of it doesn't have it. */
const NOT_DUPLICATED = ['best_speed_kmh', 'best_speed_date', 'notes'];

/** A new car with another car's values. Photos, to-dos, notes and best speed stay behind. */
export function duplicateCar(db: Db, carId: string, name: string): CarWithValues {
  return db.transaction(() => {
    const { values } = requireCarWithValues(db, carId);
    const copy = createCar(db, name);

    for (const [key, value] of Object.entries(values)) {
      if (!NOT_DUPLICATED.includes(key) && knowsField(db, key)) {
        setValue(db, copy.id, key, value);
      }
    }

    return requireCarWithValues(db, copy.id);
  });
}

/**
 * Store one field value for a car, or remove it when `value` is null or blank.
 * Unknown field keys are rejected. Returns true when something changed (and a
 * history row was written).
 */
export function setValue(
  db: Db,
  carId: string,
  fieldKey: string,
  value: string | null
): boolean {
  if (!knowsField(db, fieldKey)) {
    throw new Error(`Unknown car field key: ${fieldKey}`);
  }

  const next = value === null || value.trim() === '' ? null : value.trim();

  return db.transaction(() => {
    requireCar(db, carId);

    const row = db.get<{ value: string }>(
      'SELECT value FROM car_values WHERE car_id = ? AND field_key = ?',
      [carId, fieldKey]
    );
    const previous = row?.value ?? null;

    if (previous === next) {
      return false;
    }

    const at = deps.now();

    if (next === null) {
      db.run('DELETE FROM car_values WHERE car_id = ? AND field_key = ?', [carId, fieldKey]);
    } else {
      db.run(
        `INSERT INTO car_values (car_id, field_key, value, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (car_id, field_key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        [carId, fieldKey, next, at]
      );
    }

    recordHistory(db, {
      car_id: carId,
      kind: 'edit',
      target: 'value',
      target_id: carId,
      field_key: fieldKey,
      old_value: previous,
      new_value: next,
      changed_at: at,
    });

    return true;
  });
}

/* -------------------------------------------------------------------------- */
/* Maintenance                                                                */
/* -------------------------------------------------------------------------- */

export function addTodo(db: Db, carId: string, text: string): Todo {
  const trimmed = text.trim();

  if (trimmed === '') {
    throw new Error('A to-do item needs some text.');
  }

  return db.transaction(() => {
    requireCar(db, carId);

    const id = deps.uuid();
    const at = deps.now();
    // Last. Stored, because the server can correct the time.
    const position = listTodos(db, carId).reduce(
      (last, todo) => Math.max(last, todo.position + 1),
      todoPosition({ position: null, created_at: at })
    );

    db.run(
      `INSERT INTO maintenance (id, car_id, text, done, position, created_at)
       VALUES (?, ?, ?, 0, ?, ?)`,
      [id, carId, trimmed, position, at]
    );

    recordHistory(db, {
      car_id: carId,
      kind: 'create',
      target: 'maintenance',
      target_id: id,
      field_key: null,
      old_value: null,
      new_value: trimmed,
      changed_at: at,
      detail: JSON.stringify({ position }),
    });

    return requireTodo(db, id);
  });
}

export function editTodo(db: Db, todoId: string, text: string): Todo {
  const trimmed = text.trim();

  if (trimmed === '') {
    throw new Error('A to-do item needs some text.');
  }

  return db.transaction(() => {
    const todo = requireTodo(db, todoId);

    if (todo.text === trimmed) {
      return todo;
    }

    const at = deps.now();

    db.run('UPDATE maintenance SET text = ? WHERE id = ?', [trimmed, todoId]);

    recordHistory(db, {
      car_id: todo.car_id,
      kind: 'edit',
      target: 'maintenance',
      target_id: todoId,
      field_key: 'text',
      old_value: todo.text,
      new_value: trimmed,
      changed_at: at,
    });

    return requireTodo(db, todoId);
  });
}

export function setTodoDone(db: Db, todoId: string, done: boolean): Todo {
  return db.transaction(() => {
    const todo = requireTodo(db, todoId);

    if (todo.done === done) {
      return todo;
    }

    const at = deps.now();

    db.run('UPDATE maintenance SET done = ?, done_at = ? WHERE id = ?', [
      done ? 1 : 0,
      done ? at : null,
      todoId,
    ]);

    recordHistory(db, {
      car_id: todo.car_id,
      kind: 'edit',
      target: 'maintenance',
      target_id: todoId,
      field_key: 'done',
      old_value: todo.done ? '1' : '0',
      new_value: done ? '1' : '0',
      changed_at: at,
    });

    return requireTodo(db, todoId);
  });
}

export function deleteTodo(db: Db, todoId: string): Todo {
  return db.transaction(() => {
    const todo = requireTodo(db, todoId);

    if (todo.deleted_at !== null) {
      return todo;
    }

    const at = deps.now();

    db.run('UPDATE maintenance SET deleted_at = ? WHERE id = ?', [at, todoId]);

    recordHistory(db, {
      car_id: todo.car_id,
      kind: 'delete',
      target: 'maintenance',
      target_id: todoId,
      field_key: null,
      old_value: null,
      new_value: at,
      changed_at: at,
    });

    return requireTodo(db, todoId);
  });
}

export function listTodos(db: Db, carId: string): Todo[] {
  const rows = db.all<TodoRow>(
    `SELECT ${TODO_COLUMNS} FROM maintenance
     WHERE car_id = ? AND deleted_at IS NULL`,
    [carId]
  );

  return rows.map(toTodo).sort((a, b) => Number(a.done) - Number(b.done) || byPosition(a, b));
}

/**
 * Put a to-do immediately before another one of the same car, or last when
 * `beforeTodoId` is null. Open and done to-dos are separate lists.
 */
export function moveTodo(db: Db, todoId: string, beforeTodoId: string | null): void {
  if (beforeTodoId === todoId) {
    throw new Error('A to-do cannot be moved before itself.');
  }

  db.transaction(() => {
    const todo = requireTodo(db, todoId);
    const list = listTodos(db, todo.car_id).filter((item) => item.done === todo.done);
    const others = list.filter((item) => item.id !== todoId);
    const index =
      beforeTodoId === null
        ? others.length
        : others.findIndex((item) => item.id === beforeTodoId);

    if (index === -1) {
      throw new Error(`Cannot move to-do: ${beforeTodoId} is not in the same list.`);
    }

    if (list[index]?.id === todoId) {
      return;
    }

    const previous = others[index - 1];
    const next = others[index];
    const place = (item: Todo, position: number) => {
      db.run('UPDATE maintenance SET position = ? WHERE id = ?', [position, item.id]);
      recordHistory(db, {
        car_id: item.car_id,
        kind: 'reorder',
        target: 'maintenance',
        target_id: item.id,
        field_key: 'position',
        old_value: String(item.position),
        new_value: String(position),
        changed_at: deps.now(),
      });
    };

    if (!previous) {
      if (next) {
        place(todo, next.position - 1);
      }

      return;
    }

    const between = next ? (previous.position + next.position) / 2 : previous.position + 1;

    if (!next || (between > previous.position && between < next.position)) {
      place(todo, between);
      return;
    }

    // No room between the two, so the ones below shift down until there is.
    let last = previous.position + 1;

    place(todo, last);

    for (const item of others.slice(index)) {
      if (item.position > last) {
        break;
      }

      last += 1;
      place(item, last);
    }
  });
}

export interface OpenTodos {
  car: Pick<Car, 'id' | 'name'>;
  todos: Todo[];
}

/**
 * The to-dos of every car that has some open, done ones included, in garage
 * order. `keep` holds to-dos just ticked off, whose cars stay listed.
 */
export function listOpenTodos(db: Db, keep: ReadonlySet<string> = new Set()): OpenTodos[] {
  const rows = db.all<TodoRow & { car_name: string }>(
    `SELECT ${TODO_COLUMNS.split(', ')
      .map((column) => `maintenance.${column}`)
      .join(', ')}, cars.name AS car_name
     FROM maintenance JOIN cars ON cars.id = maintenance.car_id
     WHERE maintenance.deleted_at IS NULL AND cars.deleted_at IS NULL
     ORDER BY cars.sort_order ASC, cars.created_at ASC, cars.id ASC`
  );
  const groups: OpenTodos[] = [];
  const listed = new Set(
    rows.filter((row) => row.done !== 1 || keep.has(row.id)).map((row) => row.car_id)
  );

  for (const { car_name: name, ...row } of rows) {
    const todo = toTodo(row);

    if (!listed.has(todo.car_id)) {
      continue;
    }

    if (groups.at(-1)?.car.id !== todo.car_id) {
      groups.push({ car: { id: todo.car_id, name }, todos: [] });
    }

    groups.at(-1)?.todos.push(todo);
  }

  for (const { todos } of groups) {
    todos.sort(byPosition);
  }

  return groups;
}

function requireTodo(db: Db, todoId: string): Todo {
  const row = db.get<TodoRow>(`SELECT ${TODO_COLUMNS} FROM maintenance WHERE id = ?`, [todoId]);

  if (!row) {
    throw new Error(`Cannot undo: maintenance item ${todoId} no longer exists.`);
  }

  return toTodo(row);
}

/* -------------------------------------------------------------------------- */
/* History                                                                    */
/* -------------------------------------------------------------------------- */

export function carHistory(db: Db, carId: string): HistoryEntry[] {
  return db.all<HistoryEntry>(
    `SELECT ${HISTORY_COLUMNS} FROM history WHERE car_id = ?
     ORDER BY changed_at DESC, rowid DESC`,
    [carId]
  );
}

export function getHistoryEntry(db: Db, historyId: string): HistoryEntry | undefined {
  return db.get<HistoryEntry>(`SELECT ${HISTORY_COLUMNS} FROM history WHERE id = ?`, [historyId]);
}

interface HistoryInput {
  car_id: string | null;
  kind: HistoryKind;
  target: HistoryTarget;
  target_id: string | null;
  field_key: string | null;
  old_value: string | null;
  new_value: string | null;
  undoes_id?: string | null;
  changed_at: string;
  detail?: string | null;
}

/**
 * Write one history row. Every change goes through here, which is also what
 * queues it for the other phones in a shared garage.
 */
export function recordHistory(db: Db, input: HistoryInput): HistoryEntry {
  const shared = db.get<{ member_name: string }>('SELECT member_name FROM shared_garage');
  const entry: HistoryEntry = {
    id: deps.uuid(),
    car_id: input.car_id,
    kind: input.kind,
    target: input.target,
    target_id: input.target_id,
    field_key: input.field_key,
    old_value: input.old_value,
    new_value: input.new_value,
    undoes_id: input.undoes_id ?? null,
    changed_at: input.changed_at,
    author: shared?.member_name ?? null,
    detail: input.detail ?? null,
  };

  insertHistoryRow(db, entry);

  if (shared) {
    db.run('INSERT INTO sync_log (history_id) VALUES (?)', [entry.id]);
  }

  return entry;
}

export function insertHistoryRow(db: Db, entry: HistoryEntry): void {
  db.run(
    `INSERT INTO history (${HISTORY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      entry.author,
      entry.detail,
    ]
  );
}

interface AppliedChange {
  oldValue: string | null;
  newValue: string | null;
}

/**
 * Undo one history entry by writing its inverse as a new entry of kind `undo`.
 *
 * Undoing an `undo` entry re-applies the change it undid (redo), so repeated
 * undos toggle. Nothing is ever removed from history.
 */
export function undo(db: Db, historyId: string): HistoryEntry {
  return db.transaction(() => {
    const entry = getHistoryEntry(db, historyId);

    if (!entry) {
      throw new Error(`Cannot undo: history entry ${historyId} does not exist.`);
    }

    const at = deps.now();
    const applied = applyEntry(db, entry, false, at);

    return recordHistory(db, {
      car_id: entry.car_id,
      kind: 'undo',
      target: entry.target,
      target_id: entry.target_id,
      field_key: entry.field_key,
      old_value: applied.oldValue,
      new_value: applied.newValue,
      undoes_id: entry.id,
      changed_at: at,
    });
  });
}

/**
 * Apply an entry forwards (`forward = true`) or backwards. For an `undo` entry
 * the directions swap, because undoing an undo means redoing the original.
 */
function applyEntry(db: Db, entry: HistoryEntry, forward: boolean, at: string): AppliedChange {
  if (entry.kind === 'undo') {
    if (!entry.undoes_id) {
      throw new Error(`Cannot undo: history entry ${entry.id} has no original change.`);
    }

    const original = getHistoryEntry(db, entry.undoes_id);

    if (!original) {
      throw new Error(`Cannot undo: original history entry ${entry.undoes_id} does not exist.`);
    }

    return applyEntry(db, original, !forward, at);
  }

  switch (entry.target) {
    case 'car':
      return applyCarChange(db, entry, forward, at);
    case 'value':
      return applyValueChange(db, entry, forward, at);
    case 'maintenance':
      return applyMaintenanceChange(db, entry, forward, at);
    case 'photo':
      return applyPhotoChange(db, entry, forward, at);
    case 'servo':
      return applyServoChange(db, entry, forward, at);
    case 'esc':
      return applyEscChange(db, entry, forward, at);
    default:
      throw new Error(`Cannot undo: unknown history target "${entry.target}".`);
  }
}

function applyCarChange(
  db: Db,
  entry: HistoryEntry,
  forward: boolean,
  at: string
): AppliedChange {
  const carId = entry.target_id ?? entry.car_id;

  if (!carId) {
    throw new Error('Cannot undo: the history entry has no car.');
  }

  const car = requireCar(db, carId);

  switch (entry.kind) {
    case 'create': {
      // Cars are only ever soft-deleted, so redoing a create restores the row.
      const next = forward ? null : at;

      db.run('UPDATE cars SET deleted_at = ? WHERE id = ?', [next, carId]);

      return { oldValue: car.deleted_at, newValue: next };
    }
    case 'delete':
    case 'restore': {
      const next = (forward ? entry.new_value : entry.old_value) ?? null;
      const value = entry.kind === 'delete' && forward && next === null ? at : next;

      db.run('UPDATE cars SET deleted_at = ? WHERE id = ?', [value, carId]);

      return { oldValue: car.deleted_at, newValue: value };
    }
    case 'edit': {
      const next = forward ? entry.new_value : entry.old_value;

      if (next === null) {
        throw new Error(`Cannot undo: history entry ${entry.id} has no car name.`);
      }

      db.run('UPDATE cars SET name = ? WHERE id = ?', [next, carId]);

      return { oldValue: car.name, newValue: next };
    }
    case 'reorder': {
      const next = parseNumber(forward ? entry.new_value : entry.old_value);

      if (next === null) {
        throw new Error(`Cannot undo: history entry ${entry.id} has no garage order.`);
      }

      db.run('UPDATE cars SET sort_order = ? WHERE id = ?', [next, carId]);

      return { oldValue: String(car.sort_order), newValue: String(next) };
    }
    default:
      throw new Error(
        `Cannot undo: unsupported car history kind "${entry.kind}".`
      );
  }
}

function applyValueChange(
  db: Db,
  entry: HistoryEntry,
  forward: boolean,
  at: string
): AppliedChange {
  const carId = entry.target_id ?? entry.car_id;

  if (!carId) {
    throw new Error('Cannot undo: the history entry has no car.');
  }

  if (!entry.field_key) {
    throw new Error(`Cannot undo: history entry ${entry.id} has no field key.`);
  }

  // Motor size is gone, and fields from a newer version can't be shown.
  if (!knowsField(db, entry.field_key)) {
    throw new Error(`Cannot undo: unknown car field key ${entry.field_key}.`);
  }

  requireCar(db, carId);

  const row = db.get<{ value: string }>(
    'SELECT value FROM car_values WHERE car_id = ? AND field_key = ?',
    [carId, entry.field_key]
  );
  const current = row?.value ?? null;
  const next = forward ? entry.new_value : entry.old_value;

  if (next === null) {
    db.run('DELETE FROM car_values WHERE car_id = ? AND field_key = ?', [carId, entry.field_key]);
  } else {
    db.run(
      `INSERT INTO car_values (car_id, field_key, value, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (car_id, field_key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [carId, entry.field_key, next, at]
    );
  }

  return { oldValue: current, newValue: next };
}

function applyMaintenanceChange(
  db: Db,
  entry: HistoryEntry,
  forward: boolean,
  at: string
): AppliedChange {
  if (!entry.target_id) {
    throw new Error(`Cannot undo: history entry ${entry.id} has no maintenance item.`);
  }

  const todo = requireTodo(db, entry.target_id);

  switch (entry.kind) {
    case 'create': {
      const next = forward ? null : at;

      db.run('UPDATE maintenance SET deleted_at = ? WHERE id = ?', [next, entry.target_id]);

      return { oldValue: todo.deleted_at, newValue: next };
    }
    case 'delete':
    case 'restore': {
      const next = (forward ? entry.new_value : entry.old_value) ?? null;
      const value = entry.kind === 'delete' && forward && next === null ? at : next;

      db.run('UPDATE maintenance SET deleted_at = ? WHERE id = ?', [value, entry.target_id]);

      return { oldValue: todo.deleted_at, newValue: value };
    }
    case 'reorder': {
      const next = parseNumber(forward ? entry.new_value : entry.old_value);

      if (next === null) {
        throw new Error(`Cannot undo: history entry ${entry.id} has no to-do order.`);
      }

      db.run('UPDATE maintenance SET position = ? WHERE id = ?', [next, entry.target_id]);

      return { oldValue: String(todo.position), newValue: String(next) };
    }
    case 'edit': {
      if (entry.field_key === 'done') {
        const raw = parseNumber(forward ? entry.new_value : entry.old_value);

        if (raw === null) {
          throw new Error(`Cannot undo: history entry ${entry.id} has no done flag.`);
        }

        const done = raw !== 0;
        const doneAt = done ? at : null;

        db.run('UPDATE maintenance SET done = ?, done_at = ? WHERE id = ?', [
          done ? 1 : 0,
          doneAt,
          entry.target_id,
        ]);

        return {
          oldValue: todo.done ? '1' : '0',
          newValue: done ? '1' : '0',
        };
      }

      if (entry.field_key === 'text') {
        const next = forward ? entry.new_value : entry.old_value;

        if (next === null) {
          throw new Error(`Cannot undo: history entry ${entry.id} has no to-do text.`);
        }

        db.run('UPDATE maintenance SET text = ? WHERE id = ?', [next, entry.target_id]);

        return { oldValue: todo.text, newValue: next };
      }

      throw new Error(
        `Cannot undo: unsupported maintenance field "${entry.field_key ?? ''}".`
      );
    }
    default:
      throw new Error(
        `Cannot undo: unsupported maintenance history kind "${entry.kind}".`
      );
  }
}

function applyPhotoChange(
  db: Db,
  entry: HistoryEntry,
  forward: boolean,
  at: string
): AppliedChange {
  if (!entry.target_id) {
    throw new Error(`Cannot undo: history entry ${entry.id} has no photo.`);
  }

  const photo = db.get<{ sort_order: number; deleted_at: string | null }>(
    'SELECT sort_order, deleted_at FROM photos WHERE id = ?',
    [entry.target_id]
  );

  if (!photo) {
    throw new Error(`Cannot undo: photo ${entry.target_id} no longer exists.`);
  }

  switch (entry.kind) {
    case 'create': {
      const next = forward ? null : at;

      db.run('UPDATE photos SET deleted_at = ? WHERE id = ?', [next, entry.target_id]);

      return { oldValue: photo.deleted_at, newValue: next };
    }
    case 'delete':
    case 'restore': {
      const next = (forward ? entry.new_value : entry.old_value) ?? null;
      const value = entry.kind === 'delete' && forward && next === null ? at : next;

      db.run('UPDATE photos SET deleted_at = ? WHERE id = ?', [value, entry.target_id]);

      return { oldValue: photo.deleted_at, newValue: value };
    }
    case 'reorder': {
      const next = parseNumber(forward ? entry.new_value : entry.old_value);

      if (next === null) {
        throw new Error(`Cannot undo: history entry ${entry.id} has no photo order.`);
      }

      db.run('UPDATE photos SET sort_order = ? WHERE id = ?', [next, entry.target_id]);

      return { oldValue: String(photo.sort_order), newValue: String(next) };
    }
    default:
      throw new Error(
        `Cannot undo: unsupported photo history kind "${entry.kind}".`
      );
  }
}

interface SerializedServoRating {
  voltage: number;
  speed_s60: number | null;
  torque_kgcm: number | null;
}

interface SerializedServo {
  brand: string | null;
  model: string | null;
  /** Missing in changes from before servos had a size. */
  size?: string | null;
  ratings: SerializedServoRating[];
}

interface SerializedEsc {
  brand: string | null;
  model: string | null;
}

function parseSerialized(raw: string | null, entry: HistoryEntry, what: string): unknown {
  if (raw === null) {
    throw new Error(`Cannot undo: history entry ${entry.id} has no ${what}.`);
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error(`Cannot undo: history entry ${entry.id} has invalid ${what}.`);
  }
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseServoState(raw: string | null, entry: HistoryEntry): SerializedServo {
  const parsed = parseSerialized(raw, entry, 'servo data');

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error(`Cannot undo: history entry ${entry.id} has invalid servo data.`);
  }

  const source = parsed as Record<string, unknown>;
  const ratings: SerializedServoRating[] = [];

  if (Array.isArray(source.ratings)) {
    for (const item of source.ratings) {
      if (typeof item !== 'object' || item === null) {
        continue;
      }

      const rating = item as Record<string, unknown>;
      const voltage = optionalNumber(rating.voltage);

      if (voltage === null) {
        continue;
      }

      ratings.push({
        voltage,
        speed_s60: optionalNumber(rating.speed_s60),
        torque_kgcm: optionalNumber(rating.torque_kgcm),
      });
    }
  }

  ratings.sort((a, b) => a.voltage - b.voltage);

  return {
    brand: typeof source.brand === 'string' ? source.brand : null,
    model: typeof source.model === 'string' ? source.model : null,
    ...('size' in source
      ? { size: typeof source.size === 'string' ? source.size : null }
      : {}),
    ratings,
  };
}

function parseEscState(raw: string | null, entry: HistoryEntry): SerializedEsc {
  const parsed = parseSerialized(raw, entry, 'ESC data');

  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error(`Cannot undo: history entry ${entry.id} has invalid ESC data.`);
  }

  const source = parsed as Record<string, unknown>;

  return {
    brand: typeof source.brand === 'string' ? source.brand : null,
    model: typeof source.model === 'string' ? source.model : null,
  };
}

function serializeServo(
  db: Db,
  row: { id: string; brand: string | null; model: string | null; size: string | null },
  withSize: boolean
): string {
  const { brand, model, size } = row;
  const ratings = db.all<SerializedServoRating>(
    `SELECT voltage, speed_s60, torque_kgcm FROM servo_ratings
     WHERE servo_id = ? ORDER BY voltage ASC`,
    [row.id]
  );

  return JSON.stringify(withSize ? { brand, model, size, ratings } : { brand, model, ratings });
}

function applyServoChange(
  db: Db,
  entry: HistoryEntry,
  forward: boolean,
  at: string
): AppliedChange {
  if (!entry.target_id) {
    throw new Error(`Cannot undo: history entry ${entry.id} has no servo.`);
  }

  const servoId = entry.target_id;
  const row = db.get<{
    id: string;
    brand: string | null;
    model: string | null;
    size: string | null;
    deleted_at: string | null;
  }>('SELECT id, brand, model, size, deleted_at FROM servos WHERE id = ?', [servoId]);

  if (!row) {
    throw new Error(`Cannot undo: servo ${servoId} no longer exists.`);
  }

  switch (entry.kind) {
    case 'create': {
      const next = forward ? null : at;

      db.run('UPDATE servos SET deleted_at = ? WHERE id = ?', [next, servoId]);

      return { oldValue: row.deleted_at, newValue: next };
    }
    case 'delete':
    case 'restore': {
      const deleting = entry.kind === 'delete' ? forward : !forward;
      const next = deleting ? at : null;

      db.run('UPDATE servos SET deleted_at = ? WHERE id = ?', [next, servoId]);

      return { oldValue: row.deleted_at, newValue: next };
    }
    case 'edit': {
      const next = parseServoState(
        forward ? entry.new_value : entry.old_value,
        entry
      );
      const previous = serializeServo(db, row, next.size !== undefined);

      db.run('UPDATE servos SET brand = ?, model = ?, size = ? WHERE id = ?', [
        next.brand,
        next.model,
        next.size === undefined ? row.size : next.size,
        servoId,
      ]);
      db.run('DELETE FROM servo_ratings WHERE servo_id = ?', [servoId]);

      for (const rating of next.ratings) {
        db.run(
          `INSERT INTO servo_ratings (servo_id, voltage, speed_s60, torque_kgcm)
           VALUES (?, ?, ?, ?)`,
          [servoId, rating.voltage, rating.speed_s60, rating.torque_kgcm]
        );
      }

      return { oldValue: previous, newValue: JSON.stringify(next) };
    }
    default:
      throw new Error(
        `Cannot undo: unsupported servo history kind "${entry.kind}".`
      );
  }
}

function applyEscChange(
  db: Db,
  entry: HistoryEntry,
  forward: boolean,
  at: string
): AppliedChange {
  if (!entry.target_id) {
    throw new Error(`Cannot undo: history entry ${entry.id} has no ESC.`);
  }

  const escId = entry.target_id;
  const row = db.get<{
    id: string;
    brand: string | null;
    model: string | null;
    deleted_at: string | null;
  }>('SELECT id, brand, model, deleted_at FROM escs WHERE id = ?', [escId]);

  if (!row) {
    throw new Error(`Cannot undo: ESC ${escId} no longer exists.`);
  }

  switch (entry.kind) {
    case 'create': {
      const next = forward ? null : at;

      db.run('UPDATE escs SET deleted_at = ? WHERE id = ?', [next, escId]);

      return { oldValue: row.deleted_at, newValue: next };
    }
    case 'delete':
    case 'restore': {
      const deleting = entry.kind === 'delete' ? forward : !forward;
      const next = deleting ? at : null;

      db.run('UPDATE escs SET deleted_at = ? WHERE id = ?', [next, escId]);

      return { oldValue: row.deleted_at, newValue: next };
    }
    case 'edit': {
      const next = parseEscState(forward ? entry.new_value : entry.old_value, entry);
      const previous = JSON.stringify({ brand: row.brand, model: row.model });

      db.run('UPDATE escs SET brand = ?, model = ? WHERE id = ?', [
        next.brand,
        next.model,
        escId,
      ]);

      return { oldValue: previous, newValue: JSON.stringify(next) };
    }
    default:
      throw new Error(
        `Cannot undo: unsupported ESC history kind "${entry.kind}".`
      );
  }
}
