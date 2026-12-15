/**
 * @jest-environment node
 */
import type { Db } from './db';
import { BUILTIN_ESCS, FEATURED_ESCS } from './esc-catalog';
import {
  addEsc,
  carsUsingEsc,
  deleteEsc,
  evaluateEscInput,
  getEsc,
  listEscs,
  recentEscIds,
  seedBuiltinEscs,
  updateEsc,
} from './escs';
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

function escHistory(db: Db): HistoryEntry[] {
  return history(db).filter((entry) => entry.target === 'esc');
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

describe('escs', () => {
  it('adds a user ESC, trims text and records the create', () => {
    const db = setup();
    const esc = addEsc(db, { brand: '  Tekin  ', model: '  RX8 ' });

    expect(esc).toMatchObject({
      brand: 'Tekin',
      model: 'RX8',
      builtin: false,
      deleted_at: null,
    });
    expect(escHistory(db)).toHaveLength(1);
    expect(escHistory(db)[0]).toMatchObject({
      car_id: null,
      kind: 'create',
      target: 'esc',
      target_id: esc.id,
      field_key: null,
      old_value: null,
    });
    expect(JSON.parse(escHistory(db)[0].new_value as string)).toEqual({
      brand: 'Tekin',
      model: 'RX8',
    });

    const modelOnly = addEsc(db, { brand: '   ', model: 'Just a model' });

    expect(modelOnly.brand).toBeNull();
  });

  it('rejects duplicate ESCs ignoring case and surrounding whitespace', () => {
    const db = setup();
    const esc = addEsc(db, { brand: 'Tekin', model: 'RX8' });

    expect(evaluateEscInput(db, { brand: '  tekin ', model: 'rx8  ' })).toEqual({
      ok: false,
      error: 'That ESC is already in the list.',
    });
    expect(evaluateEscInput(db, { brand: 'tekin', model: 'RX8' }, esc.id)).toEqual({
      ok: true,
    });
    expect(() => addEsc(db, { brand: 'TEKIN', model: 'rx8' })).toThrow(
      'That ESC is already in the list.'
    );
    expect(escHistory(db)).toHaveLength(1);
  });

  it('updates and soft deletes a user ESC with history rows', () => {
    const db = setup();
    const esc = addEsc(db, { brand: 'Tekin', model: 'RX8' });

    const updated = updateEsc(db, esc.id, { brand: 'Tekin', model: 'RX8 Gen 3' });

    expect(updated.model).toBe('RX8 Gen 3');
    let entries = escHistory(db);
    let edit = entries[entries.length - 1];

    expect(edit).toMatchObject({
      car_id: null,
      kind: 'edit',
      target: 'esc',
      target_id: esc.id,
      field_key: null,
    });
    expect(JSON.parse(edit.old_value as string)).toEqual({ brand: 'Tekin', model: 'RX8' });
    expect(JSON.parse(edit.new_value as string)).toEqual({
      brand: 'Tekin',
      model: 'RX8 Gen 3',
    });

    const deleted = deleteEsc(db, esc.id);

    expect(deleted.deleted_at).not.toBeNull();
    expect(listEscs(db)).toEqual([]);
    expect(getEsc(db, esc.id)).toEqual(deleted);

    entries = escHistory(db);
    const remove = entries[entries.length - 1];

    expect(remove).toMatchObject({
      car_id: null,
      kind: 'delete',
      target: 'esc',
      target_id: esc.id,
      field_key: null,
      new_value: null,
    });
    expect(JSON.parse(remove.old_value as string)).toEqual({
      brand: 'Tekin',
      model: 'RX8 Gen 3',
    });
  });

  it('lists active ESCs sorted by brand then model case-insensitively', () => {
    const db = setup();
    const beta = addEsc(db, { brand: 'zeta', model: 'A' });
    const alpha2 = addEsc(db, { brand: 'Alpha', model: 'b' });
    const alpha1 = addEsc(db, { brand: 'alpha', model: 'A' });
    const removed = addEsc(db, { brand: 'AAA', model: 'A' });

    deleteEsc(db, removed.id);

    expect(listEscs(db).map((esc) => esc.id)).toEqual([alpha1.id, alpha2.id, beta.id]);
  });

  it('finds non-deleted cars using an ESC sorted by name', () => {
    const db = setup();
    const esc = addEsc(db, { brand: 'Tekin', model: 'RX8' });
    const other = addEsc(db, { brand: 'Tekin', model: 'RX4' });
    const zed = createCar(db, 'Zed');
    const alpha = createCar(db, 'alpha');
    const removed = createCar(db, 'Removed');

    setValue(db, zed.id, 'esc_id', esc.id);
    setValue(db, alpha.id, 'esc_id', esc.id);
    setValue(db, removed.id, 'esc_id', esc.id);
    setValue(db, alpha.id, 'servo_id', other.id);
    deleteCar(db, removed.id);

    expect(carsUsingEsc(db, esc.id)).toEqual([
      { id: alpha.id, name: 'alpha' },
      { id: zed.id, name: 'Zed' },
    ]);
    expect(carsUsingEsc(db, other.id)).toEqual([]);
  });

  it('validates ESC input', () => {
    const db = setup();

    expect(evaluateEscInput(db, { brand: ' ', model: '' })).toEqual({
      ok: false,
      error: 'Add a brand or model.',
    });
    expect(() => addEsc(db, { brand: '', model: '  ' })).toThrow('Add a brand or model.');
    expect(listEscs(db)).toEqual([]);
    expect(escHistory(db)).toEqual([]);
  });

  it('seeds all built-ins once with no history and is idempotent', () => {
    const db = setup();

    seedBuiltinEscs(db);

    const first = listEscs(db);

    expect(first).toHaveLength(BUILTIN_ESCS.length);
    expect(first.every((esc) => esc.builtin)).toBe(true);
    expect(history(db)).toEqual([]);
    expect(first.map((esc) => ({ brand: esc.brand, model: esc.model }))).toEqual(
      expect.arrayContaining(BUILTIN_ESCS.map((item) => ({ ...item })))
    );

    const idsBefore = first.map((esc) => esc.id);

    seedBuiltinEscs(db);

    expect(listEscs(db)).toHaveLength(BUILTIN_ESCS.length);
    expect(listEscs(db).map((esc) => esc.id)).toEqual(idsBefore);
    expect(history(db)).toEqual([]);
  });

  it('fills in a missing built-in without touching existing rows', () => {
    const db = setup();

    seedBuiltinEscs(db);

    const target = listEscs(db).find(
      (esc) => esc.brand === 'Hobbywing' && esc.model === 'EzRun MAX10 G2'
    );

    expect(target).toBeDefined();
    db.run('DELETE FROM escs WHERE id = ?', [target!.id]);

    const userEsc = addEsc(db, { brand: 'Tekin', model: 'RX8' });
    const beforeHistory = escHistory(db).length;

    seedBuiltinEscs(db);

    const restored = listEscs(db).find(
      (esc) => esc.brand === 'Hobbywing' && esc.model === 'EzRun MAX10 G2'
    );

    expect(restored).toBeDefined();
    expect(restored!.builtin).toBe(true);
    expect(restored!.id).toBe(target!.id);
    expect(listEscs(db)).toHaveLength(BUILTIN_ESCS.length + 1);
    expect(escHistory(db)).toHaveLength(beforeHistory);
    expect(getEsc(db, userEsc.id)).toEqual(userEsc);
  });

  it('moves built-ins with an old random id to the fixed id, with everything that used them', () => {
    const db = setup();
    const car = createCar(db, 'Car');

    db.run(
      "INSERT INTO escs (id, brand, model, builtin, created_at) VALUES ('random', 'Castle Creations', 'Mamba X', 1, 'x')"
    );
    setValue(db, car.id, 'esc_id', 'random');
    setValue(db, car.id, 'esc_id', null);
    const cleared = history(db).find((entry) => entry.old_value === 'random')!;
    setValue(db, car.id, 'esc_id', 'random');

    seedBuiltinEscs(db);

    const id = 'builtin-castle-creations-mamba-x';

    expect(getEsc(db, 'random')).toBeUndefined();
    expect(getEsc(db, id)).toMatchObject({ model: 'Mamba X', builtin: true, created_at: 'x' });
    expect(carsUsingEsc(db, id).map((item) => item.name)).toEqual(['Car']);
    expect(recentEscIds(db, 5)).toEqual([id]);

    setValue(db, car.id, 'esc_id', null);
    undo(db, cleared.id);
    expect(carsUsingEsc(db, id)).toHaveLength(1);
  });

  it('shows one entry when the user already added an ESC that is now built in', () => {
    const db = setup();

    addEsc(db, { brand: 'Castle Creations', model: 'Mamba X' });
    seedBuiltinEscs(db);

    expect(listEscs(db).filter((esc) => esc.model === 'Mamba X')).toMatchObject([
      { builtin: false },
    ]);
  });

  it('does not recreate a deleted built-in', () => {
    const db = setup();

    seedBuiltinEscs(db);

    const builtin = listEscs(db).find((esc) => esc.builtin)!;

    db.run('UPDATE escs SET deleted_at = ? WHERE id = ?', [
      '2026-01-01T00:00:00.000Z',
      builtin.id,
    ]);
    seedBuiltinEscs(db);

    expect(listEscs(db)).toHaveLength(BUILTIN_ESCS.length - 1);
    expect(getEsc(db, builtin.id)?.deleted_at).toBe('2026-01-01T00:00:00.000Z');
  });

  it('does not edit or delete built-in ESCs', () => {
    const db = setup();

    seedBuiltinEscs(db);

    const builtin = listEscs(db)[0];

    expect(() =>
      updateEsc(db, builtin.id, { brand: 'Other', model: 'ESC' })
    ).toThrow('Built-in ESCs cannot be edited.');
    expect(() => deleteEsc(db, builtin.id)).toThrow(
      'Built-in ESCs cannot be deleted.'
    );
    expect(getEsc(db, builtin.id)).toEqual(builtin);
    expect(escHistory(db)).toEqual([]);
  });

  it('throws when updating or deleting a missing ESC', () => {
    const db = setup();

    expect(() => updateEsc(db, 'missing', { brand: 'Tekin', model: 'RX8' })).toThrow(
      'ESC missing no longer exists.'
    );
    expect(() => deleteEsc(db, 'missing')).toThrow('ESC missing no longer exists.');
  });

  it('lists the featured ESCs first in their set order, then the rest alphabetically', () => {
    const db = setup();

    seedBuiltinEscs(db);
    addEsc(db, { brand: 'Aardvark', model: 'One' });

    const listed = listEscs(db).map((esc) => ({ brand: esc.brand, model: esc.model }));

    expect(listed.slice(0, FEATURED_ESCS.length)).toEqual(FEATURED_ESCS.map((item) => ({ ...item })));
    expect(listed[FEATURED_ESCS.length]).toEqual({ brand: 'Aardvark', model: 'One' });
    expect(listed[FEATURED_ESCS.length + 1]).toEqual({ brand: 'Castle Creations', model: 'Copperhead 10' });
    const ezrun = listed.filter((esc) => esc.model?.startsWith('EzRun MAX') && esc.model.includes('G2'));

    // Numbers sort in order, not as text.
    expect(ezrun.slice(1).map((esc) => esc.model)).toEqual(['EzRun MAX6 G2', 'EzRun MAX8 G2', 'EzRun MAX10 G2']);
  });

  it('lists recently picked ESCs across all cars, newest first, skipping deleted ones', () => {
    const db = setup();
    const a = addEsc(db, { brand: 'A', model: '1' });
    const b = addEsc(db, { brand: 'B', model: '2' });
    const c = addEsc(db, { brand: 'C', model: '3' });
    const one = createCar(db, 'One');
    const two = createCar(db, 'Two');

    expect(recentEscIds(db, 5)).toEqual([]);

    setValue(db, one.id, 'esc_id', a.id);
    setValue(db, two.id, 'esc_id', b.id);
    setValue(db, one.id, 'esc_id', c.id);
    setValue(db, two.id, 'esc_id', a.id);

    expect(recentEscIds(db, 5)).toEqual([a.id, c.id, b.id]);
    expect(recentEscIds(db, 2)).toEqual([a.id, c.id]);

    deleteEsc(db, c.id);

    expect(recentEscIds(db, 5)).toEqual([a.id, b.id]);
  });

  it('undoes and redoes create, edit and delete through history', () => {
    const db = setup();
    const esc = addEsc(db, { brand: 'Tekin', model: 'RX8' });
    const create = escHistory(db)[0];

    const undoCreate = undo(db, create.id);

    expect(undoCreate).toMatchObject({
      car_id: null,
      kind: 'undo',
      target: 'esc',
      target_id: esc.id,
      undoes_id: create.id,
    });
    expect(getEsc(db, esc.id)?.deleted_at).not.toBeNull();
    expect(listEscs(db)).toEqual([]);

    undo(db, undoCreate.id);
    expect(listEscs(db).map((item) => item.id)).toEqual([esc.id]);

    updateEsc(db, esc.id, { brand: 'Tekin', model: 'RX8 Gen 3' });
    const edit = escHistory(db)[escHistory(db).length - 1];

    const undoEdit = undo(db, edit.id);

    expect(getEsc(db, esc.id)).toMatchObject({ brand: 'Tekin', model: 'RX8' });
    expect(undoEdit).toMatchObject({
      kind: 'undo',
      target: 'esc',
      target_id: esc.id,
      undoes_id: edit.id,
    });
    expect(JSON.parse(undoEdit.new_value as string)).toEqual({
      brand: 'Tekin',
      model: 'RX8',
    });

    undo(db, undoEdit.id);
    expect(getEsc(db, esc.id)).toMatchObject({
      brand: 'Tekin',
      model: 'RX8 Gen 3',
    });

    deleteEsc(db, esc.id);
    const remove = escHistory(db)[escHistory(db).length - 1];

    undo(db, remove.id);
    expect(getEsc(db, esc.id)?.deleted_at).toBeNull();
    expect(listEscs(db).map((item) => item.id)).toEqual([esc.id]);

    undo(db, history(db)[history(db).length - 1].id);
    expect(getEsc(db, esc.id)?.deleted_at).not.toBeNull();
    expect(listEscs(db)).toEqual([]);
  });

  it('removes built-ins dropped from the catalog unless a car uses them', () => {
    const db = setup();

    seedBuiltinEscs(db);
    db.run(
      "INSERT INTO escs (id, brand, model, builtin, created_at) VALUES ('old-1', 'Castle Creations', 'Gone', 1, 'x'), ('old-2', 'Castle Creations', 'Kept', 1, 'x')"
    );

    const car = createCar(db, 'Car');

    setValue(db, car.id, 'esc_id', 'old-2');
    seedBuiltinEscs(db);

    expect(getEsc(db, 'old-1')?.deleted_at).not.toBeNull();
    expect(getEsc(db, 'old-2')?.deleted_at).toBeNull();
    expect(listEscs(db)).toHaveLength(BUILTIN_ESCS.length + 1);
  });
});