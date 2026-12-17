/**
 * Merging changes in a shared garage.
 *
 * Every change is a history row. `sync_log` lists the rows that are shared, and
 * each separate thing (a car's name, one field, one to-do's text) has the value
 * from the newest row that set it. Because that only depends on which rows a
 * phone has, phones with the same rows always show the same garage, whatever
 * order the rows arrived in.
 *
 * See planning/SHARED-GARAGE.md.
 */
import type { Db, SqlValue } from './db';
import { parseNumber } from './fields';
import {
  changeClock,
  HISTORY_COLUMNS,
  insertHistoryRow,
  type HistoryEntry,
  type HistoryTarget,
} from './repo';

export interface SharedGarage {
  garage_id: string;
  member_id: string;
  member_name: string;
  role: 'owner' | 'member';
  /** The newest server number this phone has. */
  last_seq: number;
}

/** A change with the number the server gave it. */
export interface NumberedChange {
  seq: number;
  change: HistoryEntry;
}

/** The shared garage this phone is in, or undefined for a garage of its own. */
export function getSharedGarage(db: Db): SharedGarage | undefined {
  return db.get<SharedGarage>(
    'SELECT garage_id, member_id, member_name, role, last_seq FROM shared_garage'
  );
}

/** Changes the server doesn't have yet, oldest first. */
export function pendingChanges(db: Db, limit: number): HistoryEntry[] {
  return db.all<HistoryEntry>(
    `SELECT ${HISTORY_COLUMNS} FROM history
     WHERE id IN (SELECT history_id FROM sync_log WHERE seq IS NULL)
     ORDER BY rowid ASC LIMIT ?`,
    [limit]
  );
}

export function countPendingChanges(db: Db): number {
  const row = db.get<{ count: number }>(
    'SELECT COUNT(*) AS count FROM sync_log WHERE seq IS NULL'
  );

  return row?.count ?? 0;
}

/**
 * Set the clock by the server's. Changes still to be sent can have times ahead
 * of it, from a phone whose clock runs fast. The next change has to come after
 * those, or the older one would win.
 */
export function followServerClock(db: Db, serverNow: number): void {
  const row = db.get<{ at: string | null }>(
    `SELECT MAX(changed_at) AS at FROM history
     WHERE id IN (SELECT history_id FROM sync_log WHERE seq IS NULL)`
  );

  changeClock().follow(serverNow);

  if (row?.at) {
    changeClock().saw(row.at);
  }
}

/**
 * Take in numbered changes from the server, this phone's own included. Returns
 * the paths of photos that were removed for good.
 */
export function receiveChanges(db: Db, items: readonly NumberedChange[]): string[] {
  const removed: string[] = [];

  db.transaction(() => {
    let newest = 0;

    for (const { seq, change } of items) {
      newest = Math.max(newest, seq);

      if (!receiveOne(db, seq, change, removed)) {
        db.run('INSERT OR REPLACE INTO sync_held (id, seq, body) VALUES (?, ?, ?)', [
          change.id,
          seq,
          JSON.stringify(change),
        ]);
      }
    }

    removed.push(...retryHeldChanges(db));
    db.run('UPDATE shared_garage SET last_seq = MAX(last_seq, ?)', [newest]);
  });

  return removed;
}

/** Try changes this version couldn't apply before, for example after an update. */
export function retryHeldChanges(db: Db): string[] {
  const removed: string[] = [];
  let progress = true;

  while (progress) {
    progress = false;

    for (const held of db.all<{ id: string; seq: number; body: string }>(
      'SELECT id, seq, body FROM sync_held ORDER BY seq ASC'
    )) {
      if (receiveOne(db, held.seq, JSON.parse(held.body) as HistoryEntry, removed)) {
        db.run('DELETE FROM sync_held WHERE id = ?', [held.id]);
        progress = true;
      }
    }
  }

  return removed;
}

/** False when this version doesn't know the change or what it belongs to. */
function receiveOne(db: Db, seq: number, change: HistoryEntry, removed: string[]): boolean {
  const known = db.get<{ changed_at: string }>('SELECT changed_at FROM history WHERE id = ?', [
    change.id,
  ]);

  if (known) {
    db.run(
      `INSERT INTO sync_log (history_id, seq) VALUES (?, ?)
       ON CONFLICT (history_id) DO UPDATE SET seq = excluded.seq`,
      [change.id, seq]
    );

    // The server corrects times from a phone whose clock runs fast.
    if (known.changed_at !== change.changed_at) {
      db.run('UPDATE history SET changed_at = ? WHERE id = ?', [change.changed_at, change.id]);
      settle(db, change, removed);
    }

    return true;
  }

  if (registersOf(change) === null || !addMissing(db, change)) {
    return false;
  }

  insertHistoryRow(db, change);
  db.run('INSERT INTO sync_log (history_id, seq) VALUES (?, ?)', [change.id, seq]);
  changeClock().saw(change.changed_at);
  settle(db, change, removed);

  return true;
}

/* -------------------------------------------------------------------------- */
/* What a change sets                                                         */
/* -------------------------------------------------------------------------- */

type Setting = [register: string, value: SqlValue];

const TABLES = {
  car: 'cars',
  maintenance: 'maintenance',
  photo: 'photos',
  servo: 'servos',
  esc: 'escs',
  field: 'custom_fields',
} as const;

/** Photo files live in one folder; a path from another phone can't leave it. */
const PHOTO_PATH = /^photos\/[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/;

/** The separate things one change sets, or null for a change it doesn't know. */
export function registersOf(change: HistoryEntry): Setting[] | null {
  const { target, kind, field_key: field, new_value: value, changed_at: at } = change;

  if (!change.target_id) {
    return null;
  }

  if (target === 'value') {
    return field && (kind === 'edit' || kind === 'undo') ? [[`value:${field}`, value]] : null;
  }

  if (!Object.prototype.hasOwnProperty.call(TABLES, target)) {
    return null;
  }

  const library = target === 'servo' || target === 'esc' || target === 'field';

  switch (kind) {
    case 'create':
      return createRegisters(change, library);
    case 'delete':
      return [['deleted', library ? at : (value ?? at)]];
    case 'restore':
      return [['deleted', null]];
    case 'purge':
      return target === 'photo' ? [['purged', 1]] : null;
    case 'reorder':
    case 'edit':
    case 'undo':
      break;
    default:
      return null;
  }

  if (field === 'sort_order') {
    const sort = parseNumber(value);

    return sort === null ? null : [['sort', sort]];
  }

  // Not called `sort_order`: versions before to-dos could move would take that
  // as a column they have. This way they keep the change for after an update.
  if (target === 'maintenance' && field === 'position') {
    const position = parseNumber(value);

    return position === null ? null : [['position', position]];
  }

  if (target === 'maintenance' && field === 'done') {
    return [['done', value === '1' ? 1 : 0]];
  }

  if ((target === 'car' && field === 'name') || (target === 'maintenance' && field === 'text')) {
    return value === null ? null : [[field, value]];
  }

  if (field !== null) {
    return null;
  }

  if (library && parseObject(value) !== null) {
    return libraryRegisters(target, value);
  }

  // Undoing an add, a delete or a restore.
  return kind === 'undo' ? [['deleted', value]] : null;
}

function createRegisters(change: HistoryEntry, library: boolean): Setting[] | null {
  const { target, new_value: value } = change;
  const detail = parseObject(change.detail);
  const sort = detail?.sort_order;
  const position = detail?.position;
  const settings: Setting[] = [
    ['created', change.changed_at],
    ['deleted', null],
  ];

  if (value === null || (library && parseObject(value) === null)) {
    return null;
  }

  if (typeof sort === 'number') {
    settings.push(['sort', sort]);
  }

  if (target === 'maintenance' && typeof position === 'number') {
    settings.push(['position', position]);
  }

  if (target === 'photo') {
    return PHOTO_PATH.test(value) ? settings : null;
  }

  settings.push(
    ...(library
      ? libraryRegisters(target, value)
      : [[target === 'car' ? 'name' : 'text', value] satisfies Setting])
  );

  return settings;
}

/**
 * A servo's size is separate from the rest, so an edit on a phone whose version
 * doesn't have sizes leaves it alone.
 */
function libraryRegisters(target: HistoryTarget, value: string | null): Setting[] {
  const data = parseObject(value);
  const settings: Setting[] = [['data', value]];

  if (target === 'servo' && data && 'size' in data) {
    settings.push(['size', typeof data.size === 'string' ? data.size : null]);
  }

  return settings;
}

function parseObject(raw: string | null): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw ?? '');

    return typeof parsed === 'object' && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Newest change wins                                                         */
/* -------------------------------------------------------------------------- */

export interface Winner {
  at: string;
  id: string;
  value: SqlValue;
}

/** The newest shared change for each thing about one car, to-do, photo and so on. */
export function winners(db: Db, target: HistoryTarget, targetId: string): Map<string, Winner> {
  const result = new Map<string, Winner>();

  for (const change of db.all<HistoryEntry>(
    `SELECT ${HISTORY_COLUMNS} FROM history
     WHERE target = ? AND target_id = ? AND id IN (SELECT history_id FROM sync_log)`,
    [target, targetId]
  )) {
    for (const [register, value] of registersOf(change) ?? []) {
      const best = result.get(register);

      if (
        !best ||
        change.changed_at > best.at ||
        (change.changed_at === best.at && change.id > best.id)
      ) {
        result.set(register, { at: change.changed_at, id: change.id, value });
      }
    }
  }

  return result;
}

/** Write the winning values for whatever this change is about. */
export function settle(db: Db, change: HistoryEntry, removed: string[]): void {
  const id = String(change.target_id);
  const won = winners(db, change.target, id);

  if (change.target === 'value') {
    const field = String(change.field_key);
    const winner = won.get(`value:${field}`);

    if (winner) {
      setCarValue(db, id, field, winner);
    }

    return;
  }

  const table = TABLES[change.target];

  if (won.has('purged')) {
    const photo = db.get<{ file_path: string }>('SELECT file_path FROM photos WHERE id = ?', [id]);

    if (photo) {
      db.run('DELETE FROM photos WHERE id = ?', [id]);
      removed.push(photo.file_path);
    }

    return;
  }

  const set = (column: string, value: SqlValue) =>
    db.run(`UPDATE ${table} SET ${column} = ? WHERE id = ?`, [value, id]);

  for (const [register, { value, at }] of won) {
    switch (register) {
      case 'created':
        set('created_at', value);
        break;
      case 'deleted':
        set('deleted_at', value);
        break;
      case 'sort':
        set('sort_order', value);
        break;
      case 'done':
        set('done', value);
        set('done_at', value === 1 ? at : null);
        break;
      case 'data':
        setLibraryData(db, table, id, String(value));
        break;
      case 'name':
      case 'text':
      case 'size':
      case 'position':
        set(register, value);
        break;
    }
  }
}

function setCarValue(db: Db, carId: string, field: string, { value, at }: Winner): void {
  if (value === null) {
    db.run('DELETE FROM car_values WHERE car_id = ? AND field_key = ?', [carId, field]);
    return;
  }

  db.run(
    `INSERT INTO car_values (car_id, field_key, value, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (car_id, field_key)
     DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [carId, field, value, at]
  );
}

function setLibraryData(db: Db, table: string, id: string, raw: string): void {
  const data = parseObject(raw) ?? {};
  const text = (value: unknown) => (typeof value === 'string' ? value : null);
  const number = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) ? value : null;

  if (table === 'custom_fields') {
    db.run('UPDATE custom_fields SET name = ?, unit = ?, section = ? WHERE id = ?', [
      text(data.name) ?? '',
      text(data.unit),
      text(data.section),
      id,
    ]);
    return;
  }

  db.run(`UPDATE ${table} SET brand = ?, model = ? WHERE id = ?`, [
    text(data.brand),
    text(data.model),
    id,
  ]);

  if (table !== 'servos') {
    return;
  }

  db.run('DELETE FROM servo_ratings WHERE servo_id = ?', [id]);

  for (const item of Array.isArray(data.ratings) ? data.ratings : []) {
    const voltage = number(item?.voltage);

    if (voltage !== null) {
      db.run(
        `INSERT OR REPLACE INTO servo_ratings (servo_id, voltage, speed_s60, torque_kgcm)
         VALUES (?, ?, ?, ?)`,
        [id, voltage, number(item.speed_s60), number(item.torque_kgcm)]
      );
    }
  }
}

/** Make sure the row a change is about exists. False when it can't be made yet. */
function addMissing(db: Db, change: HistoryEntry): boolean {
  const id = String(change.target_id);
  const { car_id: carId, changed_at: at } = change;
  const exists = (table: string, rowId: string) =>
    db.get(`SELECT 1 FROM ${table} WHERE id = ?`, [rowId]) !== undefined;

  if (change.target === 'value') {
    return carId === id && exists('cars', id);
  }

  if (change.target === 'car') {
    if (carId !== id) {
      return false;
    }
  } else if (carId !== null && !exists('cars', carId)) {
    return false;
  }

  if (exists(TABLES[change.target], id)) {
    return true;
  }

  if (change.kind !== 'create') {
    // A photo removed for good has no row any more. A change made to it before
    // that was known still joins the history.
    return change.target === 'photo' && winners(db, 'photo', id).has('purged');
  }

  switch (change.target) {
    case 'car':
      db.run("INSERT INTO cars (id, name, sort_order, created_at) VALUES (?, '', 0, ?)", [id, at]);
      return true;
    case 'servo':
    case 'esc':
      db.run(`INSERT INTO ${TABLES[change.target]} (id, created_at) VALUES (?, ?)`, [id, at]);
      return true;
    case 'field':
      db.run("INSERT INTO custom_fields (id, name, created_at) VALUES (?, '', ?)", [id, at]);
      return true;
    case 'photo':
      if (carId !== null) {
        db.run(
          `INSERT INTO photos (id, car_id, file_path, sort_order, created_at)
           VALUES (?, ?, ?, 0, ?)`,
          [id, carId, change.new_value, at]
        );
      }

      return carId !== null;
    case 'maintenance':
      if (carId !== null) {
        db.run("INSERT INTO maintenance (id, car_id, text, created_at) VALUES (?, ?, '', ?)", [
          id,
          carId,
          at,
        ]);
      }

      return carId !== null;
  }
}
