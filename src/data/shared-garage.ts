/**
 * Moving between a garage of your own and a shared one. A phone is only ever in
 * one garage. Before joining replaces the garage, the old one is kept in
 * `saved_garages` so it can be brought back. Photo files stay on the phone.
 */
import { applyBackup, buildBackup, parseBackup, type Backup, type BackupTables } from './backup';
import { matchCustomFields } from './custom-fields';
import type { Db, SqlValue } from './db';
import { seedBuiltinEscs } from './escs';
import {
  changeClock,
  getRepoDeps,
  insertHistoryRow,
  recordHistory,
  type HistoryEntry,
  type HistoryKind,
  type HistoryTarget,
} from './repo';
import {
  getSharedGarage,
  receiveChanges,
  registersOf,
  retryHeldChanges,
  settle,
  winners,
  type NumberedChange,
  type SharedGarage,
} from './sync';

export type Membership = Omit<SharedGarage, 'last_seq'>;

/** The garage as the server stores it when sharing starts: everything but photo files. */
export function buildBase(db: Db): Backup {
  return buildBackup(db, () => null);
}

/** Sharing has started from `base`. Anything changed since then still has to be sent. */
export function startSharing(db: Db, membership: Membership, base: Backup): void {
  db.transaction(() => {
    const sent = new Set(base.tables.history.map((row) => row.id));

    setMembership(db, membership);

    for (const row of db.all<{ id: string }>('SELECT id FROM history ORDER BY rowid ASC')) {
      if (!sent.has(row.id)) {
        db.run('INSERT INTO sync_log (history_id) VALUES (?)', [row.id]);
      }
    }
  });
}

/**
 * Replace this phone's garage with a shared one. With `addMine`, the cars that
 * were on the phone are added to it.
 */
export function joinGarage(
  db: Db,
  membership: Membership,
  base: unknown,
  changes: readonly NumberedChange[],
  addMine: boolean
): void {
  const shared = parseBackup(JSON.stringify(base));

  db.transaction(() => {
    const mine = saveGarage(db);

    clearSync(db);
    applyBackup(db, shared, 'replace', () => {});
    seedBuiltinEscs(db);
    setMembership(db, membership);
    receiveChanges(db, changes);

    if (addMine) {
      addGarage(db, matchCustomFields(db, mine.tables), membership.member_name);
    }
  });
}

/** This phone used the garage's recovery code, so its person is the owner now. */
export function becomeOwner(db: Db): void {
  db.run("UPDATE shared_garage SET role = 'owner'");
}

/** Stop syncing. The cars stay on the phone as its own garage. */
export function leaveGarage(db: Db): void {
  db.transaction(() => clearSync(db));
}

/** On start: catch up the clock, and try changes an older version couldn't apply. */
export function resumeSharing(db: Db): string[] {
  if (!getSharedGarage(db)) {
    return [];
  }

  const newest = db.get<{ at: string | null }>(
    'SELECT MAX(changed_at) AS at FROM history WHERE id IN (SELECT history_id FROM sync_log)'
  );

  if (newest?.at) {
    changeClock().saw(newest.at);
  }

  return db.transaction(() => retryHeldChanges(db));
}

/** When the garage that was replaced by joining was saved, or null without one. */
export function savedGarageDate(db: Db): string | null {
  const row = db.get<{ saved_at: string }>(
    'SELECT saved_at FROM saved_garages ORDER BY saved_at DESC LIMIT 1'
  );

  return row?.saved_at ?? null;
}

/** Swap the saved garage with the one on the phone. Only outside a shared garage. */
export function restoreSavedGarage(db: Db): void {
  if (getSharedGarage(db)) {
    throw new Error('Leave the shared garage first.');
  }

  db.transaction(() => {
    const saved = db.get<{ id: string; body: string }>(
      'SELECT id, body FROM saved_garages ORDER BY saved_at DESC LIMIT 1'
    );

    if (!saved) {
      return;
    }

    const backup = parseBackup(saved.body);

    saveGarage(db);
    db.run('DELETE FROM saved_garages WHERE id = ?', [saved.id]);
    applyBackup(db, backup, 'replace', () => {});
    seedBuiltinEscs(db);
  });
}

function saveGarage(db: Db): Backup {
  const backup = buildBase(db);

  // An empty garage isn't worth keeping and shouldn't hide an earlier one.
  if (backup.tables.cars.length > 0 || backup.tables.servos.length > 0) {
    db.run('INSERT INTO saved_garages (id, saved_at, body) VALUES (?, ?, ?)', [
      getRepoDeps().uuid(),
      getRepoDeps().now(),
      JSON.stringify(backup),
    ]);
  }

  return backup;
}

function setMembership(db: Db, membership: Membership): void {
  db.run(
    `INSERT INTO shared_garage (only_row, garage_id, member_id, member_name, role)
     VALUES (1, ?, ?, ?, ?)`,
    [membership.garage_id, membership.member_id, membership.member_name, membership.role]
  );
}

function clearSync(db: Db): void {
  db.run('DELETE FROM sync_log');
  db.run('DELETE FROM sync_held');
  db.run('DELETE FROM shared_garage');
}

/* -------------------------------------------------------------------------- */
/* Adding the phone's own garage to a shared one                              */
/* -------------------------------------------------------------------------- */

type ThingTarget = Exclude<HistoryTarget, 'value'>;
type Row = Record<string, SqlValue>;

/** Cars first: photos and to-dos belong to one. */
const THINGS = [
  ['car', 'cars'],
  ['servo', 'servos'],
  ['esc', 'escs'],
  ['field', 'custom_fields'],
  ['photo', 'photos'],
  ['maintenance', 'maintenance'],
] as const;

/**
 * Send everything in `mine` as changes, with its history. Things the garage
 * already has (after leaving and joining again) only get the changes it missed.
 */
function addGarage(db: Db, mine: BackupTables, author: string): void {
  const known = new Set(db.all<{ id: string }>('SELECT id FROM history').map((row) => row.id));
  const created = new Set(
    mine.history.filter((row) => row.kind === 'create').map((row) => row.target_id)
  );
  const added: { target: ThingTarget; row: Row }[] = [];

  for (const [target, table] of THINGS) {
    const rows = mine[table] as unknown as Row[];
    const missing = rows.filter(
      (row) =>
        row.builtin !== 1 && !db.get(`SELECT 1 FROM ${table} WHERE id = ?`, [row.id])
    );

    for (const row of target === 'car' ? afterOtherCars(db, missing) : missing) {
      const names = Object.keys(row);

      db.run(
        `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
        names.map((name) => row[name])
      );
      added.push({ target, row });

      // Normally the old history has this row already.
      if (!created.has(String(row.id))) {
        const [, first] = stateOf(target, row, mine)[0];

        recordHistory(db, {
          ...about(target, row),
          kind: 'create',
          field_key: null,
          old_value: null,
          new_value: target === 'photo' ? String(row.file_path) : String(first),
          changed_at: String(row.created_at),
        });
      }
    }
  }

  const addedIds = new Set(added.map((item) => item.row.id));

  insertRows(db, 'car_values', mine.car_values.filter((row) => addedIds.has(row.car_id)));
  insertRows(db, 'servo_ratings', mine.servo_ratings.filter((row) => addedIds.has(row.servo_id)));

  const missed: HistoryEntry[] = [];

  for (const row of mine.history) {
    const entry = { detail: null, ...row, author } as HistoryEntry;
    const table = THINGS.find(([target]) => target === row.target)?.[1] ?? 'cars';

    // Changes to something removed for good have nothing to apply to.
    if (
      !known.has(row.id) &&
      registersOf(entry) !== null &&
      db.get(`SELECT 1 FROM ${table} WHERE id = ?`, [row.target_id])
    ) {
      insertHistoryRow(db, entry);
      db.run('INSERT INTO sync_log (history_id) VALUES (?)', [entry.id]);
      missed.push(entry);
    }
  }

  for (const entry of missed) {
    if (!addedIds.has(entry.target_id)) {
      settle(db, entry, []);
    }
  }

  for (const { target, row } of added) {
    matchHistoryTo(db, target, row, mine);
  }
}

/** The same order as before, below the cars that are already in the garage. */
function afterOtherCars(db: Db, cars: Row[]): Row[] {
  const last = db.get<{ sort: number | null }>('SELECT MAX(sort_order) AS sort FROM cars')?.sort;

  if (typeof last !== 'number') {
    return cars;
  }

  return [...cars]
    .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
    .map((car, index) => ({ ...car, sort_order: last + 1 + index }));
}

function insertRows(db: Db, table: string, rows: readonly object[]): void {
  for (const row of rows as readonly Row[]) {
    const names = Object.keys(row);

    db.run(
      `INSERT OR REPLACE INTO ${table} (${names.join(', ')})
       VALUES (${names.map(() => '?').join(', ')})`,
      names.map((name) => row[name])
    );
  }
}

/** Everything that can be set about a thing. The first one is what "create" carries. */
function stateOf(
  target: ThingTarget,
  row: Row,
  mine: BackupTables
): [register: string, value: SqlValue][] {
  const deleted: [string, SqlValue] = ['deleted', row.deleted_at];

  switch (target) {
    case 'car':
      return [
        ['name', row.name],
        ['sort', row.sort_order],
        deleted,
        ...mine.car_values
          .filter((value) => value.car_id === row.id)
          .map((value): [string, SqlValue] => [`value:${value.field_key}`, value.value]),
      ];
    case 'maintenance':
      return [
        ['text', row.text],
        ['done', row.done],
        ...(typeof row.position === 'number' ? [['position', row.position] as [string, SqlValue]] : []),
        deleted,
      ];
    case 'photo':
      return [['sort', row.sort_order], deleted];
    case 'servo': {
      const ratings = mine.servo_ratings
        .filter((rating) => rating.servo_id === row.id)
        .map(({ voltage, speed_s60, torque_kgcm }) => ({ voltage, speed_s60, torque_kgcm }))
        .sort((a, b) => a.voltage - b.voltage);

      const { brand, model, size } = row;
      const data = size ? { brand, model, size, ratings } : { brand, model, ratings };

      return [['data', JSON.stringify(data)], deleted];
    }
    case 'esc':
      return [['data', JSON.stringify({ brand: row.brand, model: row.model })], deleted];
    case 'field':
      return [
        ['data', JSON.stringify({ name: row.name, unit: row.unit, section: row.section })],
        deleted,
      ];
  }
}

function about(target: HistoryTarget, row: Row): Pick<HistoryEntry, 'car_id' | 'target' | 'target_id'> {
  const id = String(row.id);
  const carId =
    target === 'car' || target === 'value' ? id : row.car_id === undefined ? null : row.car_id;

  return { car_id: carId as string | null, target, target_id: id };
}

/** Add a change for anything the old history doesn't explain, such as the new position. */
function matchHistoryTo(db: Db, target: ThingTarget, row: Row, mine: BackupTables): void {
  const id = String(row.id);
  const won = new Map([...winners(db, target, id), ...winners(db, 'value', id)]);
  const wanted = new Map(stateOf(target, row, mine));

  // A value the old history has but the car no longer does.
  for (const register of won.keys()) {
    if (register.startsWith('value:') && !wanted.has(register)) {
      wanted.set(register, null);
    }
  }

  let last: HistoryEntry | undefined;

  for (const [register, value] of wanted) {
    const current = won.get(register)?.value ?? null;

    if (register === 'deleted' ? (current === null) === (value === null) : current === value) {
      continue;
    }

    const isValue = register.startsWith('value:');
    const [kind, field] = CHANGES[register] ?? ['edit', isValue ? register.slice(6) : null];

    last = recordHistory(db, {
      ...about(isValue ? 'value' : target, row),
      kind: register === 'deleted' && value === null ? 'restore' : kind,
      field_key: field,
      old_value: current === null ? null : String(current),
      new_value: value === null ? null : String(value),
      changed_at: getRepoDeps().now(),
    });

    if (isValue) {
      settle(db, last, []);
    }
  }

  settle(db, { ...about(target, row), field_key: null } as HistoryEntry, []);
}

const CHANGES: Record<string, [HistoryKind, string | null]> = {
  name: ['edit', 'name'],
  text: ['edit', 'text'],
  done: ['edit', 'done'],
  sort: ['reorder', 'sort_order'],
  position: ['reorder', 'position'],
  deleted: ['delete', null],
};
