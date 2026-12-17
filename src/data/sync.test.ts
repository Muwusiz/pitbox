/**
 * @jest-environment node
 */
import {
  allCustomFields,
  createCustomField,
  deleteCustomField,
  editCustomField,
} from './custom-fields';
import type { Db } from './db';
import { addEsc, builtinEscId, deleteEsc, listEscs, seedBuiltinEscs, updateEsc } from './escs';
import { customKey } from './fields';
import { migrate } from './migrate';
import { addPhoto, deletePhoto, listPhotos, movePhoto, purgeDeletedPhotos } from './photos';
import {
  addTodo,
  ChangeClock,
  createCar,
  deleteCar,
  deleteTodo,
  editTodo,
  listCars,
  listDeletedCars,
  listTodos,
  moveCar,
  moveTodo,
  renameCar,
  resetRepoDeps,
  restoreCar,
  setChangeClock,
  setRepoDeps,
  setTodoDone,
  setValue,
  undo,
  type HistoryEntry,
} from './repo';
import { addServo, deleteServo, listServos, updateServo } from './servos';
import {
  buildBase,
  becomeOwner,
  joinGarage,
  leaveGarage,
  restoreSavedGarage,
  savedGarageDate,
  startSharing,
} from './shared-garage';
import {
  countPendingChanges,
  followServerClock,
  getSharedGarage,
  pendingChanges,
  receiveChanges,
  retryHeldChanges,
  type NumberedChange,
} from './sync';
import { readSettings } from './settings';
import { openTestDb } from './test-db';

let realTime = Date.UTC(2026, 11, 15, 9);
let ids = 0;

/** What the real server does with changes: one order, no times in the future. */
class FakeServer {
  base: unknown;
  log: NumberedChange[] = [];
  private lastFix = 0;

  save(change: HistoryEntry, author: string): void {
    if (this.log.some((item) => item.change.id === change.id)) {
      return;
    }

    let at = change.changed_at;

    if (Date.parse(at) > realTime) {
      this.lastFix = Math.max(realTime, this.lastFix + 1);
      at = new Date(this.lastFix).toISOString();
    }

    // Over the wire and back.
    this.log.push({
      seq: this.log.length + 1,
      change: JSON.parse(JSON.stringify({ ...change, changed_at: at, author })),
    });
  }
}

class Phone {
  db: Db;
  clock: ChangeClock;

  constructor(
    readonly name: string,
    skew = 0
  ) {
    this.db = openTestDb();
    this.clock = new ChangeClock(() => realTime + skew);
    migrate(this.db);
    this.do((db) => seedBuiltinEscs(db));
  }

  do<T>(fn: (db: Db) => T): T {
    setChangeClock(this.clock);

    return fn(this.db);
  }

  member(role: 'owner' | 'member') {
    return { garage_id: 'g', member_id: this.name, member_name: this.name, role } as const;
  }

  share(server: FakeServer): void {
    this.do((db) => {
      const base = buildBase(db);

      server.base = JSON.parse(JSON.stringify(base));
      startSharing(db, this.member('owner'), base);
    });
  }

  join(server: FakeServer, addMine = false): void {
    this.do((db) => joinGarage(db, this.member('member'), server.base, server.log, addMine));
  }

  send(server: FakeServer, limit = 1000): void {
    this.do((db) => {
      for (const change of pendingChanges(db, limit)) {
        server.save(change, this.name);
      }
    });
  }

  fetch(server: FakeServer, limit = 100000): string[] {
    return this.do((db) => {
      const after = getSharedGarage(db)!.last_seq;

      followServerClock(db, realTime);

      return receiveChanges(db, server.log.slice(after, after + limit));
    });
  }
}

/** Everything a person could see, in a fixed order. */
function contents(phone: Phone): Record<string, unknown[]> {
  const result: Record<string, unknown[]> = {};

  for (const table of ['cars', 'photos', 'maintenance', 'servos', 'custom_fields', 'history']) {
    result[table] = phone.db.all(`SELECT * FROM ${table} ORDER BY id`);
  }

  result.escs = phone.db.all('SELECT * FROM escs WHERE builtin = 0 ORDER BY id');
  result.car_values = phone.db.all('SELECT * FROM car_values ORDER BY car_id, field_key');
  result.ratings = phone.db.all('SELECT * FROM servo_ratings ORDER BY servo_id, voltage');

  return result;
}

function syncAll(server: FakeServer, phones: Phone[]): void {
  for (const phone of phones) {
    phone.send(server);
  }

  for (const phone of phones) {
    phone.fetch(server);
    expect(phone.do((db) => countPendingChanges(db))).toBe(0);
    expect(phone.db.all('SELECT * FROM sync_held')).toEqual([]);
  }
}

beforeEach(() => {
  realTime = Date.UTC(2026, 11, 15, 9);
  ids = 0;
  setRepoDeps({ uuid: () => `id-${String((ids += 1)).padStart(6, '0')}` });
});

afterEach(() => {
  resetRepoDeps();
  setChangeClock(new ChangeClock());
});

function pair(): { server: FakeServer; a: Phone; b: Phone; carId: string } {
  const server = new FakeServer();
  const a = new Phone('Ann');
  const b = new Phone('Bob');
  const carId = a.do((db) => createCar(db, 'Kraton')).id;

  a.share(server);
  b.join(server);

  return { server, a, b, carId };
}

describe('syncing', () => {
  it('sends changes with their author and nothing from before sharing', () => {
    const { server, a, b, carId } = pair();

    expect(listCars(b.db)).toEqual(listCars(a.db));
    a.do((db) => setValue(db, carId, 'pinion', '22'));
    expect(a.do((db) => pendingChanges(db, 10))).toHaveLength(1);
    syncAll(server, [a, b]);

    expect(listCars(b.db)[0].values.pinion).toBe('22');
    expect(b.db.all("SELECT author FROM history WHERE target = 'value'")).toEqual([
      { author: 'Ann' },
    ]);
    expect(contents(b)).toEqual(contents(a));
  });

  it('keeps the newest edit of one field, however late the older one arrives', () => {
    const { server, a, b, carId } = pair();

    a.do((db) => setValue(db, carId, 'pinion', 'old'));
    realTime += 60_000;
    b.do((db) => setValue(db, carId, 'pinion', 'new'));
    b.do((db) => setValue(db, carId, 'spur', '50'));
    syncAll(server, [b]);
    syncAll(server, [a, b]);

    expect(listCars(a.db)[0].values).toEqual({ pinion: 'new', spur: '50' });
    expect(contents(b)).toEqual(contents(a));
  });

  it('lets an edit win over a later-looking time from a phone whose clock is ahead', () => {
    const server = new FakeServer();
    const a = new Phone('Ann', 3 * 86_400_000);
    const b = new Phone('Bob');
    const carId = b.do((db) => createCar(db, 'Kraton')).id;

    b.share(server);
    a.join(server);
    a.do((db) => setValue(db, carId, 'pinion', 'fast clock 1'));
    a.do((db) => setValue(db, carId, 'pinion', 'fast clock 2'));
    syncAll(server, [a, b]);
    expect(listCars(b.db)[0].values.pinion).toBe('fast clock 2');
    expect(contents(b)).toEqual(contents(a));

    realTime += 1000;
    b.do((db) => setValue(db, carId, 'pinion', 'right clock'));
    syncAll(server, [a, b]);
    expect(listCars(a.db)[0].values.pinion).toBe('right clock');
    expect(contents(b)).toEqual(contents(a));
  });

  it('picks the same winner everywhere for edits in the same millisecond', () => {
    const { server, a, b, carId } = pair();
    // Each phone's clock has already ticked a different number of times.
    const same = new Date(realTime + 500).toISOString();

    for (const [phone, value] of [[b, 'from Bob'], [a, 'from Ann']] as const) {
      phone.do((db) => setValue(db, carId, 'pinion', value));
      phone.db.run("UPDATE history SET changed_at = ? WHERE field_key = 'pinion'", [same]);
      phone.db.run("UPDATE car_values SET updated_at = ? WHERE field_key = 'pinion'", [same]);
    }

    realTime += 1000;
    syncAll(server, [a, b]);
    expect(contents(b)).toEqual(contents(a));
  });

  it('keeps edits in order when a fast clock is corrected before they are sent', () => {
    const { server, a, carId } = pair();
    const fast = new Phone('Cat', 60_000);

    fast.join(server);
    fast.do((db) => renameCar(db, carId, 'first'));
    fast.fetch(server);
    fast.do((db) => renameCar(db, carId, 'second'));
    syncAll(server, [fast, a]);

    for (const phone of [fast, a]) {
      expect(phone.do((db) => listCars(db))[0].name).toBe('second');
    }
  });

  it('lets a new edit win on a phone whose clock runs slow', () => {
    const { server, a, b, carId } = pair();
    const slow = new Phone('Cat', -3_600_000);

    a.do((db) => setValue(db, carId, 'pinion', 'first'));
    a.send(server);
    slow.join(server);
    slow.do((db) => setValue(db, carId, 'pinion', 'second'));
    syncAll(server, [a, slow, b]);
    syncAll(server, [a, slow, b]);
    expect(listCars(a.db)[0].values.pinion).toBe('second');
    expect(contents(slow)).toEqual(contents(a));
  });

  it('keeps a deleted car deleted, with the edit in it when restored', () => {
    const { server, a, b, carId } = pair();

    a.do((db) => deleteCar(db, carId));
    realTime += 1000;
    b.do((db) => setValue(db, carId, 'pinion', '24'));
    syncAll(server, [a, b]);
    expect(listCars(a.db)).toEqual([]);
    b.do((db) => restoreCar(db, carId));
    syncAll(server, [a, b]);
    expect(listCars(a.db)[0].values.pinion).toBe('24');
  });

  it('points at the same built-in ESC on every phone', () => {
    const { server, a, b, carId } = pair();
    const esc = builtinEscId('Castle Creations', 'Mamba X');

    a.do((db) => setValue(db, carId, 'esc_id', esc));
    syncAll(server, [a, b]);
    expect(listEscs(b.db).some((item) => item.id === listCars(b.db)[0].values.esc_id)).toBe(true);
  });

  it('removes a photo everywhere for good, even when someone restores it late', () => {
    const { server, a, b, carId } = pair();
    const photo = a.do((db) => addPhoto(db, carId, 'photos/one.jpg'));

    a.do((db) => deletePhoto(db, photo.id));
    syncAll(server, [a, b]);

    const deletion = b.db.get<{ id: string }>("SELECT id FROM history WHERE kind = 'delete'")!;

    b.do((db) => undo(db, deletion.id));
    realTime += 40 * 86_400_000;
    a.do((db) => purgeDeletedPhotos(db, 30, () => {}));
    b.send(server);
    a.send(server);
    a.fetch(server);
    expect(b.fetch(server)).toEqual(['photos/one.jpg']);
    expect(listPhotos(b.db, carId)).toEqual([]);
    expect(contents(b)).toEqual(contents(a));
  });

  it('keeps a change it does not know and refuses a photo path outside the folder', () => {
    const { server, a, b, carId } = pair();
    const change = (id: string, more: Partial<HistoryEntry>) =>
      ({
        id,
        car_id: carId,
        kind: 'create',
        target: 'photo',
        target_id: `${id}-t`,
        field_key: null,
        old_value: null,
        new_value: 'photos/../../x.jpg',
        undoes_id: null,
        changed_at: new Date(realTime).toISOString(),
        author: null,
        detail: null,
        ...more,
      }) as HistoryEntry;

    server.save(change('bad-path', {}), 'Ann');
    server.save(change('future', { target: 'lap-time' as 'car' }), 'Ann');
    server.save(change('fine', { target: 'value', kind: 'edit', target_id: carId, field_key: 'pinion', new_value: '9' }), 'Ann');
    a.fetch(server);
    b.fetch(server);

    expect(listPhotos(b.db, carId)).toEqual([]);
    expect(listCars(b.db)[0].values.pinion).toBe('9');
    expect(b.db.all('SELECT id FROM sync_held ORDER BY id')).toEqual([
      { id: 'bad-path' },
      { id: 'future' },
    ]);
    expect(b.do((db) => retryHeldChanges(db))).toEqual([]);
    expect(getSharedGarage(b.db)!.last_seq).toBe(3);
  });
});

describe('servo sizes', () => {
  const size = (phone: Phone) => listServos(phone.db).map((servo) => servo.size);

  it('keeps a size when a phone without sizes edits the servo, and can clear it', () => {
    const { server, a, b } = pair();
    const servo = a.do((db) => addServo(db, { brand: 'Savox', model: 'S1', size: 'Standard', ratings: [] }));

    syncAll(server, [a, b]);
    expect(size(b)).toEqual(['Standard']);

    b.do((db) => {
      updateServo(db, servo.id, { brand: 'Savox', model: 'S2', ratings: [] });
      // As version 0.2.3 writes it.
      db.run(
        `UPDATE history SET new_value = '{"brand":"Savox","model":"S2","ratings":[]}'
         WHERE target = 'servo' AND kind = 'edit'`
      );
    });
    syncAll(server, [b, a]);
    expect(listServos(a.db)).toMatchObject([{ model: 'S2', size: 'Standard' }]);

    a.do((db) => updateServo(db, servo.id, { brand: 'Savox', model: 'S2', size: null, ratings: [] }));
    syncAll(server, [a, b]);
    expect(size(b)).toEqual([null]);
  });
});

describe('to-do order', () => {
  const texts = (phone: Phone, carId: string) =>
    phone.do((db) => listTodos(db, carId).map((todo) => todo.text));

  it('moves a to-do on every phone and can be undone', () => {
    const { server, a, b, carId } = pair();
    const [one] = a.do((db) => ['one', 'two', 'three'].map((text) => addTodo(db, carId, text)));

    a.do((db) => moveTodo(db, one.id, null));
    syncAll(server, [a, b]);
    expect(texts(b, carId)).toEqual(['two', 'three', 'one']);

    const moved = b.db.get<{ id: string }>("SELECT id FROM history WHERE kind = 'reorder'")!;

    b.do((db) => undo(db, moved.id));
    syncAll(server, [a, b]);
    expect(texts(a, carId)).toEqual(['one', 'two', 'three']);
  });

  it('keeps the order for someone whose to-dos come along when joining', () => {
    const { server, a } = pair();
    const c = new Phone('Cat');
    const carId = c.do((db) => {
      const { id } = createCar(db, 'Slash');
      const todos = ['one', 'two'].map((text) => addTodo(db, id, text));

      moveTodo(db, todos[1].id, todos[0].id);

      return id;
    });

    c.join(server, true);
    syncAll(server, [c, a]);
    expect(texts(a, carId)).toEqual(['two', 'one']);
  });
});

describe('joining and leaving', () => {
  it('adds my cars below the others, with their history', () => {
    const { server, a } = pair();
    const c = new Phone('Cat');
    const [second, first] = c.do((db) => {
      const servo = addServo(db, { brand: 'Savox', model: 'S1', ratings: [{ voltage: 6, speed_s60: 0.1, torque_kgcm: 20 }] });
      const x = createCar(db, 'Second');
      const y = createCar(db, 'First');

      setValue(db, x.id, 'pinion', '15');
      setValue(db, x.id, 'servo_id', servo.id);
      setTodoDone(db, addTodo(db, x.id, 'Grease diffs').id, true);
      addPhoto(db, x.id, 'photos/x.jpg');
      deleteCar(db, createCar(db, 'Gone').id);
      // As in databases from 0.2.0 and from merged imports.
      db.run('UPDATE history SET detail = NULL');
      db.run("DELETE FROM history WHERE target = 'value' AND field_key = 'pinion'");
      db.run('DELETE FROM history WHERE target_id = ?', [y.id]);

      return [x, y];
    });

    c.join(server, true);
    expect(listCars(c.db).map((car) => car.name)).toEqual(['Kraton', 'First', 'Second']);
    syncAll(server, [c, a]);

    expect(listCars(a.db).map((car) => car.name)).toEqual(['Kraton', 'First', 'Second']);
    expect(listCars(a.db)[2].values.pinion).toBe('15');
    expect(listDeletedCars(a.db).map((car) => car.name)).toEqual(['Gone']);
    expect(listTodos(a.db, second.id)).toMatchObject([{ text: 'Grease diffs', done: true }]);
    expect(listServos(a.db)).toMatchObject([{ model: 'S1', ratings: [{ voltage: 6 }] }]);
    expect(listPhotos(a.db, second.id)).toHaveLength(1);
    expect(first.name).toBe('First');
    expect(contents(a)).toEqual(contents(c));
  });

  it('brings back my own garage after leaving, and swaps back again', () => {
    const { server } = pair();
    const c = new Phone('Cat');

    c.do((db) => setValue(db, createCar(db, 'Mine').id, 'pinion', '15'));

    const before = contents(c);

    c.join(server);
    expect(listCars(c.db).map((car) => car.name)).toEqual(['Kraton']);
    expect(() => c.do((db) => restoreSavedGarage(db))).toThrow('Leave the shared garage first.');
    c.do((db) => leaveGarage(db));
    expect(getSharedGarage(c.db)).toBeUndefined();
    expect(savedGarageDate(c.db)).not.toBeNull();
    c.do((db) => restoreSavedGarage(db));
    expect(contents(c)).toEqual(before);
    c.do((db) => restoreSavedGarage(db));
    expect(listCars(c.db).map((car) => car.name)).toEqual(['Kraton']);
  });

  it('makes a member the owner without touching anything else', () => {
    const { b } = pair();
    const before = contents(b);
    const { role, ...rest } = getSharedGarage(b.db)!;

    expect(role).toBe('member');
    b.do((db) => becomeOwner(db));
    expect(getSharedGarage(b.db)).toEqual({ ...rest, role: 'owner' });
    expect(contents(b)).toEqual(before);
  });

  it('merges edits made between leaving and joining again', () => {
    const { server, a, b, carId } = pair();

    b.do((db) => leaveGarage(db));
    b.do((db) => setValue(db, carId, 'spur', '46'));
    b.do((db) => setValue(db, carId, 'pinion', 'older'));
    realTime += 1000;
    a.do((db) => setValue(db, carId, 'pinion', 'newer'));
    a.send(server);
    b.join(server, true);
    syncAll(server, [b, a]);

    expect(listCars(a.db)).toHaveLength(1);
    expect(listCars(a.db)[0].values).toEqual({ pinion: 'newer', spur: '46' });
    expect(contents(a)).toEqual(contents(b));
  });

  it('sends what changed while the first copy was uploading', () => {
    const server = new FakeServer();
    const a = new Phone('Ann');
    const b = new Phone('Bob');

    a.do((db) => {
      const base = buildBase(db);

      server.base = JSON.parse(JSON.stringify(base));
      createCar(db, 'During upload');
      startSharing(db, a.member('owner'), base);
    });
    b.join(server);
    syncAll(server, [a, b]);
    expect(listCars(b.db).map((car) => car.name)).toEqual(['During upload']);
  });
});

/** A small repeatable random source, so a failure can be run again. */
function random(seed: number) {
  let state = seed;

  return (max: number) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;

    return Math.floor((state / 0x80000000) * max);
  };
}

function randomEdit(phone: Phone, roll: (max: number) => number): void {
  phone.do((db) => {
    const pick = <T>(list: T[]): T | undefined => list[roll(list.length)];
    const cars = listCars(db);
    const car = pick(cars);
    const servo = pick(listServos(db));
    const esc = pick(listEscs(db).filter((item) => !item.builtin));
    const label = `n${roll(1000)}`;

    if (!car || roll(12) === 0) {
      createCar(db, label);
      return;
    }

    const todo = pick(listTodos(db, car.id));
    const photo = pick(listPhotos(db, car.id));

    switch (roll(20)) {
      case 0: renameCar(db, car.id, label); break;
      case 1: deleteCar(db, car.id); break;
      case 2: { const gone = pick(listDeletedCars(db)); if (gone) restoreCar(db, gone.id); break; }
      case 3: moveCar(db, car.id, pick([...cars.filter((c) => c.id !== car.id), null])?.id ?? null); break;
      case 4: case 5: setValue(db, car.id, pick(['pinion', 'spur'])!, roll(4) ? label : null); break;
      case 6: addTodo(db, car.id, label); break;
      case 7: if (todo) editTodo(db, todo.id, label); break;
      case 8: if (todo) setTodoDone(db, todo.id, !todo.done); break;
      case 9: if (todo) deleteTodo(db, todo.id); break;
      case 10: addPhoto(db, car.id, `photos/${label}-${roll(1e6)}.jpg`); break;
      case 11: if (photo) deletePhoto(db, photo.id); break;
      case 12: if (photo) movePhoto(db, photo.id, null); break;
      case 13: { const s = addServo(db, { brand: 'S', model: label, size: roll(2) ? 'Mini' : null, ratings: [] }); setValue(db, car.id, 'servo_id', s.id); break; }
      case 14: if (servo) { if (roll(3)) updateServo(db, servo.id, { brand: 'S', model: label, size: [undefined, null, 'Micro', 'Shorty'][roll(4)], ratings: [{ voltage: 1 + roll(5), speed_s60: 1, torque_kgcm: null }] }); else deleteServo(db, servo.id); } break;
      case 15: if (esc) { if (roll(3)) updateEsc(db, esc.id, { brand: 'E', model: `${label}-${roll(1e6)}` }); else deleteEsc(db, esc.id); } else addEsc(db, { brand: 'E', model: `${label}-${roll(1e6)}` }); break;
      case 17: {
        const field = pick(allCustomFields(db));
        const named = { name: label, unit: pick(['', 'wt', 'mm'])! };

        try {
          if (!field || !roll(4)) createCustomField(db, named, 'Gearing');
          else if (roll(3)) editCustomField(db, field.id, named);
          else deleteCustomField(db, field.id);
        } catch {
          // The name is taken.
        }
        break;
      }
      case 18: { const field = pick(allCustomFields(db)); if (field) setValue(db, car.id, customKey(field.id), roll(4) ? label : null); break; }
      case 19: if (todo) moveTodo(db, todo.id, pick([...listTodos(db, car.id).filter((t) => t.id !== todo.id && t.done === todo.done), null])?.id ?? null); break;
      case 16: {
        const entry = pick(db.all<{ id: string }>("SELECT id FROM history WHERE kind <> 'purge'"));

        try {
          if (entry) undo(db, entry.id);
        } catch {
          // Some changes can't be undone, for example to a photo that's gone.
        }
        break;
      }
    }
  });
}

describe('custom values in a shared garage', () => {
  it('puts one value on every car on every phone, in the section it was added to', () => {
    const { server, a, b, carId } = pair();
    const key = a.do((db) => createCustomField(db, { name: ' Shock oil ', unit: 'wt' }, 'Gearing'));

    a.do((db) => setValue(db, carId, key, '35'));
    syncAll(server, [a, b]);

    expect(allCustomFields(b.db)).toEqual(allCustomFields(a.db));
    expect(allCustomFields(b.db)).toMatchObject([{ name: 'Shock oil', unit: 'wt', section: 'Gearing' }]);
    expect(listCars(b.db)[0].values[key]).toBe('35');
    expect(
      readSettings(b.db).carLayout.find((section) => section.key === 'gearing')?.items.at(-1)
    ).toBe(key);

    // Bob fills it in on another car without making it again.
    const other = b.do((db) => createCar(db, 'Slash')).id;

    b.do((db) => setValue(db, other, key, '40'));
    syncAll(server, [a, b]);
    expect(listCars(a.db).find((car) => car.id === other)?.values[key]).toBe('40');
    expect(contents(a)).toEqual(contents(b));
  });

  it('renames, deletes and brings back a value everywhere', () => {
    const { server, a, b, carId } = pair();
    const key = a.do((db) => createCustomField(db, { name: 'Shock oil', unit: 'wt' }, null));
    const { id } = allCustomFields(a.db)[0];

    a.do((db) => setValue(db, carId, key, '35'));
    syncAll(server, [a, b]);
    b.do((db) => editCustomField(db, id, { name: 'Front shock oil', unit: 'cSt' }));
    syncAll(server, [a, b]);
    expect(allCustomFields(a.db)).toMatchObject([{ name: 'Front shock oil', unit: 'cSt' }]);

    b.do((db) => deleteCustomField(db, id));
    syncAll(server, [a, b]);
    expect(allCustomFields(a.db)[0].deleted_at).not.toBeNull();

    expect(a.do((db) => createCustomField(db, { name: 'front shock oil', unit: 'cst' }, null))).toBe(key);
    syncAll(server, [a, b]);
    expect(allCustomFields(b.db)).toMatchObject([{ name: 'Front shock oil', deleted_at: null }]);
    expect(listCars(b.db)[0].values[key]).toBe('35');
  });

  it('uses the same value when someone joins with one of the same name', () => {
    const { server, a, carId } = pair();
    const c = new Phone('Cat');
    const key = a.do((db) => createCustomField(db, { name: 'Shock oil', unit: 'wt' }, 'Car'));

    a.do((db) => setValue(db, carId, key, '35'));
    a.send(server);

    const mine = c.do((db) => {
      const id = createCar(db, 'Mine').id;

      setValue(db, id, createCustomField(db, { name: 'shock oil', unit: 'WT' }, 'Car'), '50');
      setValue(db, id, createCustomField(db, { name: 'Body', unit: '' }, 'Car'), 'Clear');

      return id;
    });

    c.join(server, true);
    syncAll(server, [c, a]);
    syncAll(server, [c, a]);

    expect(allCustomFields(a.db).map((field) => field.name)).toEqual(['Shock oil', 'Body']);
    expect(listCars(a.db).find((car) => car.id === mine)?.values[key]).toBe('50');
    expect(contents(a)).toEqual(contents(c));
  });

  it('takes in values added while the phone was on an older version', () => {
    const { server, a, b, carId } = pair();
    const key = a.do((db) => createCustomField(db, { name: 'Shock oil', unit: 'wt' }, 'Car'));

    a.do((db) => setValue(db, carId, key, '35'));
    a.send(server);

    // An older version stores the car's value and sets the definition aside.
    b.do((db) => {
      const [definition, value] = server.log.slice(-2);

      receiveChanges(db, [value]);
      db.run('INSERT INTO sync_held (id, seq, body) VALUES (?, ?, ?)', [
        definition.change.id,
        definition.seq,
        JSON.stringify(definition.change),
      ]);
      retryHeldChanges(db);
    });

    expect(allCustomFields(b.db)).toMatchObject([{ name: 'Shock oil', unit: 'wt' }]);
    expect(listCars(b.db)[0].values[key]).toBe('35');
  });
});

describe('random edits on several phones', () => {
  it.each(Array.from({ length: 40 }, (_, seed) => seed + 1))(
    'ends up the same everywhere (seed %i)',
    (seed) => {
      const roll = random(seed * 7919);
      const server = new FakeServer();
      const phones = [new Phone('Ann'), new Phone('Bob', 90_000), new Phone('Cat', -3_600_000)];
      const late = new Phone('Dad', 5_000);

      for (let i = 0; i < 15; i += 1) {
        realTime += roll(5000);
        randomEdit(phones[0], roll);
        randomEdit(phones[2], roll);
        randomEdit(late, roll);
      }

      phones[0].share(server);
      phones[1].join(server);
      phones[2].join(server, true);

      for (let i = 0; i < 160; i += 1) {
        const phone = phones[roll(phones.length)];

        realTime += roll(3) === 0 ? 0 : roll(60_000);

        switch (roll(6)) {
          case 0: phone.send(server, 1 + roll(5)); break;
          case 1: phone.fetch(server, 1 + roll(5)); break;
          default: randomEdit(phone, roll);
        }

        if (i === 90) {
          late.join(server, true);
          phones.push(late);
        }

        if (i % 50 === 49) {
          realTime += 35 * 86_400_000;
          phones[0].do((db) => purgeDeletedPhotos(db, 30, () => {}));
        }
      }

      syncAll(server, phones);
      syncAll(server, phones);

      for (const phone of phones.slice(1)) {
        expect(contents(phone)).toEqual(contents(phones[0]));
      }

      expect(phones[0].db.all('PRAGMA foreign_key_check')).toEqual([]);

      // Someone who only joins now gets the same garage.
      const newcomer = new Phone('Eve');

      newcomer.join(server);
      expect(contents(newcomer)).toEqual(contents(phones[0]));
    }
  );
});
