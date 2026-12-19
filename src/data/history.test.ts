/**
 * @jest-environment node
 */
import type { Db } from './db';
import { addEsc, updateEsc } from './escs';
import {
  carTimeline,
  describeEntry,
  formatHistoryDate,
  groupHistoryByDay,
} from './history';
import { migrate } from './migrate';
import { addPhoto, deletePhoto } from './photos';
import {
  addTodo,
  createCar,
  deleteCar,
  deleteTodo,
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
import { addServo, updateServo } from './servos';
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

function describeLast(db: Db): { title: string; detail: string | null } {
  return describeEntry(db, lastHistory(db));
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

describe('describeEntry', () => {
  it('describes value changes with display units and arrows', () => {
    const db = setup();
    const car = createCar(db, 'Talion');

    setValue(db, car.id, 'pinion', '16');
    setValue(db, car.id, 'pinion', '17');
    expect(describeLast(db)).toEqual({ title: 'Pinion', detail: '16 → 17 T' });

    setValue(db, car.id, 'cells', '4');
    setValue(db, car.id, 'cells', '6');
    expect(describeLast(db)).toEqual({ title: 'Cell count', detail: '4S → 6S' });

    setValue(db, car.id, 'motor_kv', '2050');
    expect(describeLast(db)).toEqual({ title: 'Motor kV', detail: 'none → 2050 kV' });

    setValue(db, car.id, 'weight_g', '2000');
    setValue(db, car.id, 'weight_g', '2100');
    expect(describeLast(db)).toEqual({ title: 'Weight', detail: '4.41 → 4.63 lb' });
  });

  it('resolves ESC and servo ids to labels', () => {
    const db = setup();
    const car = createCar(db, 'Talion');
    const first = addEsc(db, { brand: 'Hobbywing', model: 'EzRun MAX10 G2' });
    const second = addEsc(db, { brand: 'Tekin', model: 'RX8' });
    const servo = addServo(db, {
      brand: 'Savox',
      model: 'SB-2290SG',
      ratings: [],
    });

    setValue(db, car.id, 'esc_id', first.id);
    expect(describeLast(db)).toEqual({
      title: 'ESC',
      detail: 'Hobbywing EzRun MAX10 G2',
    });

    setValue(db, car.id, 'esc_id', second.id);
    expect(describeLast(db)).toEqual({
      title: 'ESC',
      detail: 'Hobbywing EzRun MAX10 G2 → Tekin RX8',
    });

    setValue(db, car.id, 'servo_id', servo.id);
    expect(describeLast(db)).toEqual({
      title: 'Steering servo',
      detail: 'Savox SB-2290SG',
    });
  });

  it('describes photos, to-dos, car changes and library changes', () => {
    const db = setup();
    const car = createCar(db, 'Talion');
    const other = createCar(db, 'Slash');

    expect(describeEntry(db, history(db)[0])).toEqual({
      title: 'Created car',
      detail: null,
    });

    const photo = addPhoto(db, car.id, 'photos/a.jpg');
    expect(describeLast(db)).toEqual({ title: 'Added photo', detail: null });
    deletePhoto(db, photo.id);
    expect(describeLast(db)).toEqual({ title: 'Deleted photo', detail: null });

    const todo = addTodo(db, car.id, 'Grease the diff');
    expect(describeLast(db)).toEqual({
      title: 'Added to-do',
      detail: 'Grease the diff',
    });
    setTodoDone(db, todo.id, true);
    expect(describeLast(db)).toEqual({
      title: 'Ticked off to-do',
      detail: 'Grease the diff',
    });
    deleteTodo(db, todo.id);
    expect(describeLast(db)).toEqual({
      title: 'Deleted to-do',
      detail: 'Grease the diff',
    });

    renameCar(db, car.id, 'talion');
    expect(describeLast(db)).toEqual({ title: 'Renamed', detail: 'Talion → talion' });

    moveCar(db, car.id, other.id);
    expect(describeLast(db)).toEqual({ title: 'Moved in garage', detail: null });

    const servo = addServo(db, {
      brand: 'Savox',
      model: 'SB-2290SG',
      ratings: [{ voltage: 6, speed_s60: 0.1, torque_kgcm: 30 }],
    });
    expect(describeLast(db)).toEqual({
      title: 'Added servo',
      detail: 'Savox SB-2290SG',
    });
    updateServo(db, servo.id, {
      brand: 'Savox',
      model: 'SB-2290SG',
      ratings: [{ voltage: 8.4, speed_s60: 0.09, torque_kgcm: 35 }],
    });
    expect(describeLast(db)).toEqual({
      title: 'Edited servo',
      detail: 'Savox SB-2290SG',
    });

    const esc = addEsc(db, { brand: 'Tekin', model: 'RX8' });
    updateEsc(db, esc.id, { brand: 'Tekin', model: 'RX8 Gen 3' });
    expect(describeLast(db)).toEqual({
      title: 'Edited ESC',
      detail: 'Tekin RX8 Gen 3',
    });

    deleteCar(db, other.id);
    const deleted = db.all<HistoryEntry>(
      "SELECT * FROM history WHERE target = 'car' AND target_id = ? ORDER BY rowid DESC LIMIT 1",
      [other.id]
    )[0];
    expect(describeEntry(db, deleted)).toEqual({ title: 'Deleted car', detail: null });

    restoreCar(db, other.id);
    const restored = db.all<HistoryEntry>(
      "SELECT * FROM history WHERE target = 'car' AND target_id = ? ORDER BY rowid DESC LIMIT 1",
      [other.id]
    )[0];
    expect(describeEntry(db, restored)).toEqual({ title: 'Restored car', detail: null });
  });

  it('describes an undo with the change it reverses', () => {
    const db = setup();
    const car = createCar(db, 'Talion');

    setValue(db, car.id, 'pinion', '16');
    setValue(db, car.id, 'pinion', '17');
    const edit = lastHistory(db);

    undo(db, edit.id);
    expect(describeLast(db)).toEqual({
      title: 'Undid: Pinion',
      detail: '17 → 16 T',
    });

    const servo = addServo(db, {
      brand: 'Savox',
      model: 'SB-2290SG',
      ratings: [],
    });
    updateServo(db, servo.id, {
      brand: 'Savox',
      model: 'SB-2290SG Plus',
      ratings: [],
    });
    const servoEdit = lastHistory(db);

    undo(db, servoEdit.id);
    expect(describeLast(db)).toEqual({
      title: 'Undid: Edited servo',
      detail: 'Savox SB-2290SG',
    });
  });
});

describe('carTimeline', () => {
  it('includes the car history and only the library entries for its current servo and ESC', () => {
    const db = setup();
    const car = createCar(db, 'One');
    const other = createCar(db, 'Two');
    const servoA = addServo(db, { brand: 'Savox', model: 'A', ratings: [] });
    const servoB = addServo(db, { brand: 'Savox', model: 'B', ratings: [] });
    const escA = addEsc(db, { brand: 'Tekin', model: 'A' });
    const escB = addEsc(db, { brand: 'Tekin', model: 'B' });

    setValue(db, car.id, 'servo_id', servoA.id);
    setValue(db, car.id, 'esc_id', escA.id);
    updateServo(db, servoA.id, { brand: 'Savox', model: 'A2', ratings: [] });
    updateEsc(db, escA.id, { brand: 'Tekin', model: 'A2' });

    // Other parts and other cars stay out of this car's timeline.
    updateServo(db, servoB.id, { brand: 'Savox', model: 'B2', ratings: [] });
    updateEsc(db, escB.id, { brand: 'Tekin', model: 'B2' });
    setValue(db, other.id, 'servo_id', servoB.id);
    setValue(db, other.id, 'esc_id', escB.id);

    const timeline = carTimeline(db, car.id);
    const relevant = history(db)
      .filter(
        (entry) =>
          entry.car_id === car.id ||
          (entry.car_id === null &&
            ((entry.target === 'servo' && entry.target_id === servoA.id) ||
              (entry.target === 'esc' && entry.target_id === escA.id)))
      )
      .reverse()
      .map((entry) => entry.id);

    expect(timeline.map((entry) => entry.id)).toEqual(relevant);

    const targets = timeline.map((entry) => `${entry.target}:${entry.target_id ?? ''}`);

    expect(targets.some((value) => value.includes(servoB.id))).toBe(false);
    expect(targets.some((value) => value.includes(escB.id))).toBe(false);
    expect(targets).toContain(`servo:${servoA.id}`);
    expect(targets).toContain(`esc:${escA.id}`);

    // Switching ESC changes which library history is shown.
    setValue(db, car.id, 'esc_id', escB.id);
    const switched = carTimeline(db, car.id);
    const switchedLibraryIds = switched
      .filter((entry) => entry.car_id === null && entry.target === 'esc')
      .map((entry) => entry.target_id);

    expect(switchedLibraryIds.every((id) => id === escB.id)).toBe(true);
    expect(switchedLibraryIds).toContain(escB.id);
  });

  it('returns entries newest first', () => {
    const db = setup();
    const car = createCar(db, 'One');

    setValue(db, car.id, 'motor', 'Velineon');
    setValue(db, car.id, 'pinion', '17');

    const timeline = carTimeline(db, car.id);

    expect(timeline.map((entry) => entry.field_key)).toEqual([
      'pinion',
      'motor',
      null,
    ]);
  });
});

describe('day grouping', () => {
  it('labels today, yesterday and older days in local time', () => {
    const now = new Date(2026, 11, 15, 10, 0, 0);
    const make = (id: string, date: Date): HistoryEntry => ({
      id,
      car_id: 'car',
      kind: 'edit',
      target: 'value',
      target_id: 'car',
      field_key: 'pinion',
      old_value: '16',
      new_value: '17',
      undoes_id: null,
      changed_at: date.toISOString(),
      author: null,
      detail: null,
    });
    const entries = [
      make('today', new Date(2026, 11, 15, 9, 30, 0)),
      make('yesterday', new Date(2026, 11, 14, 18, 0, 0)),
      make('older', new Date(2026, 11, 12, 14, 32, 0)),
    ];

    const groups = groupHistoryByDay(entries, now);

    expect(groups.map((group) => group.title)).toEqual([
      'Today',
      'Yesterday',
      expect.stringMatching(/^(12 Dec|Dec 12,) 2026$/),
    ]);
    expect(groups.map((group) => group.entries[0].id)).toEqual([
      'today',
      'yesterday',
      'older',
    ]);
    expect(formatHistoryDate(entries[2].changed_at)).toMatch(/^(12 Dec|Dec 12,) 2026$/);
  });
});
