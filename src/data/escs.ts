/**
 * ESC library: brand + model. Built-in Castle Creations and Hobbywing models
 * are seeded on startup; the user can add their own.
 * Cars point at an ESC through the `esc_id` car value.
 *
 * CONTRACT (fixed by the reviewer; other code is written against these
 * signatures, so don't change them): the M3 data worker fills in the bodies.
 */
import type { Db } from './db';
import { BUILTIN_ESCS, FEATURED_ESCS } from './esc-catalog';
import { getRepoDeps, recordHistory } from './repo';
import type { CarRef } from './servos';

export interface Esc {
  id: string;
  brand: string | null;
  model: string | null;
  builtin: boolean;
  created_at: string;
  deleted_at: string | null;
}

export interface EscInput {
  brand: string;
  model: string;
}

interface EscRow {
  id: string;
  brand: string | null;
  model: string | null;
  builtin: number;
  created_at: string;
  deleted_at: string | null;
}

const ESC_COLUMNS = 'id, brand, model, builtin, created_at, deleted_at';

function cleanPart(value: string): string | null {
  const trimmed = value.trim();

  return trimmed === '' ? null : trimmed;
}

function pairKey(brand: string | null, model: string | null): string {
  return `${(brand ?? '').trim().toLowerCase()}\u0000${(model ?? '').trim().toLowerCase()}`;
}

function serialize(brand: string | null, model: string | null): string {
  return JSON.stringify({ brand, model });
}

/** Brand or model needed; no duplicate brand + model among non-deleted ESCs. */
export function evaluateEscInput(
  db: Db,
  input: EscInput,
  editingId?: string
): { ok: true } | { ok: false; error: string } {
  const brand = cleanPart(input.brand);
  const model = cleanPart(input.model);

  if (brand === null && model === null) {
    return { ok: false, error: 'Add a brand or model.' };
  }

  const key = pairKey(brand, model);
  const existing = db.all<{ id: string; brand: string | null; model: string | null }>(
    'SELECT id, brand, model FROM escs WHERE deleted_at IS NULL'
  );

  for (const esc of existing) {
    if (esc.id === editingId) {
      continue;
    }

    if (pairKey(esc.brand, esc.model) === key) {
      return { ok: false, error: 'That ESC is already in the list.' };
    }
  }

  return { ok: true };
}

export function addEsc(db: Db, input: EscInput): Esc {
  const checked = evaluateEscInput(db, input);

  if (!checked.ok) {
    throw new Error(checked.error);
  }

  const brand = cleanPart(input.brand);
  const model = cleanPart(input.model);

  return db.transaction(() => {
    const { now, uuid } = getRepoDeps();
    const id = uuid();
    const at = now();

    db.run(
      'INSERT INTO escs (id, brand, model, builtin, created_at) VALUES (?, ?, ?, 0, ?)',
      [id, brand, model, at]
    );

    recordHistory(db, {
      car_id: null,
      kind: 'create',
      target: 'esc',
      target_id: id,
      field_key: null,
      old_value: null,
      new_value: serialize(brand, model),
      changed_at: at,
    });

    return requireEsc(db, id);
  });
}

/** Only for the user's own ESCs; throws for built-in ones. */
export function updateEsc(db: Db, escId: string, input: EscInput): Esc {
  return db.transaction(() => {
    const previous = requireEsc(db, escId);

    if (previous.builtin) {
      throw new Error('Built-in ESCs cannot be edited.');
    }

    const checked = evaluateEscInput(db, input, escId);

    if (!checked.ok) {
      throw new Error(checked.error);
    }

    const brand = cleanPart(input.brand);
    const model = cleanPart(input.model);
    const at = getRepoDeps().now();

    db.run('UPDATE escs SET brand = ?, model = ? WHERE id = ?', [brand, model, escId]);

    recordHistory(db, {
      car_id: null,
      kind: 'edit',
      target: 'esc',
      target_id: escId,
      field_key: null,
      old_value: serialize(previous.brand, previous.model),
      new_value: serialize(brand, model),
      changed_at: at,
    });

    return requireEsc(db, escId);
  });
}

/** Soft delete, only for the user's own ESCs; throws for built-in ones. */
export function deleteEsc(db: Db, escId: string): Esc {
  return db.transaction(() => {
    const esc = requireEsc(db, escId);

    if (esc.builtin) {
      throw new Error('Built-in ESCs cannot be deleted.');
    }

    if (esc.deleted_at !== null) {
      return esc;
    }

    const at = getRepoDeps().now();

    db.run('UPDATE escs SET deleted_at = ? WHERE id = ?', [at, escId]);

    recordHistory(db, {
      car_id: null,
      kind: 'delete',
      target: 'esc',
      target_id: escId,
      field_key: null,
      old_value: serialize(esc.brand, esc.model),
      new_value: null,
      changed_at: at,
    });

    return requireEsc(db, escId);
  });
}

/**
 * Non-deleted ESCs: the featured ones first in their set order, then the rest
 * by brand then model (case-insensitive).
 */
export function listEscs(db: Db): Esc[] {
  const rows = db.all<EscRow>(
    `SELECT ${ESC_COLUMNS} FROM escs WHERE deleted_at IS NULL`
  );
  // An ESC the user added before it became a built-in stands in for the built-in.
  const own = new Set(
    rows.filter((esc) => esc.builtin !== 1).map((esc) => pairKey(esc.brand, esc.model))
  );
  const escs = rows
    .filter((esc) => esc.builtin !== 1 || !own.has(pairKey(esc.brand, esc.model)))
    .map(toEsc);

  return escs.sort((a, b) => {
    const featured = featuredRank(a) - featuredRank(b);

    if (featured !== 0) {
      return featured;
    }

    const brand = compareText(a.brand, b.brand);

    if (brand !== 0) {
      return brand;
    }

    const model = compareText(a.model, b.model);

    if (model !== 0) {
      return model;
    }

    if (a.created_at !== b.created_at) {
      return a.created_at < b.created_at ? -1 : 1;
    }

    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Ids of the ESCs most recently picked for any car, newest first, at most
 * `limit`. Read from the history of `esc_id` changes; deleted ESCs are skipped.
 */
export function recentEscIds(db: Db, limit: number): string[] {
  return db
    .all<{ id: string }>(
      `SELECT history.new_value AS id FROM history
       JOIN escs ON escs.id = history.new_value
       WHERE history.target = 'value'
         AND history.field_key = 'esc_id'
         AND history.new_value IS NOT NULL
         AND escs.deleted_at IS NULL
       GROUP BY history.new_value
       ORDER BY MAX(history.changed_at) DESC
       LIMIT ?`,
      [limit]
    )
    .map((row) => row.id);
}

/** Any ESC by id, deleted ones included. */
export function getEsc(db: Db, escId: string): Esc | undefined {
  const row = db.get<EscRow>(`SELECT ${ESC_COLUMNS} FROM escs WHERE id = ?`, [escId]);

  return row ? toEsc(row) : undefined;
}

/** Non-deleted cars whose `esc_id` is this ESC, sorted by name. */
export function carsUsingEsc(db: Db, escId: string): CarRef[] {
  return db.all<CarRef>(
    `SELECT cars.id, cars.name FROM car_values
     JOIN cars ON cars.id = car_values.car_id
     WHERE car_values.field_key = 'esc_id'
       AND car_values.value = ?
       AND cars.deleted_at IS NULL
     ORDER BY LOWER(cars.name) ASC, cars.name ASC, cars.id ASC`,
    [escId]
  );
}

/** The same on every phone, so cars in a shared garage point at the same ESC. */
export function builtinEscId(brand: string, model: string): string {
  return `builtin-${`${brand} ${model}`.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

/**
 * Insert any built-in ESC from the catalog that isn't in the table yet, and
 * remove built-ins no longer in the catalog that no car uses. Built-ins seeded
 * by version 0.2.0 and older had a random id, so those are moved to the fixed
 * one. Safe to run on every start.
 */
export function seedBuiltinEscs(db: Db): void {
  db.transaction(() => {
    for (const item of BUILTIN_ESCS) {
      const id = builtinEscId(item.brand, item.model);
      const old = db.all<EscRow>(
        `SELECT ${ESC_COLUMNS} FROM escs WHERE builtin = 1 AND id <> ?
         AND LOWER(TRIM(brand)) = LOWER(?) AND LOWER(TRIM(model)) = LOWER(?)`,
        [id, item.brand, item.model]
      );

      db.run(
        `INSERT OR IGNORE INTO escs (id, brand, model, builtin, created_at, deleted_at)
         VALUES (?, ?, ?, 1, ?, ?)`,
        [
          id,
          item.brand,
          item.model,
          old[0]?.created_at ?? getRepoDeps().now(),
          old[0]?.deleted_at ?? null,
        ]
      );

      for (const esc of old) {
        moveEscId(db, esc.id, id);
      }
    }

    // A built-in dropped from the catalog goes away too, unless a car uses it.
    const catalog = new Set(BUILTIN_ESCS.map((item) => pairKey(item.brand, item.model)));
    const builtins = db.all<{ id: string; brand: string | null; model: string | null }>(
      'SELECT id, brand, model FROM escs WHERE builtin = 1 AND deleted_at IS NULL'
    );

    for (const esc of builtins) {
      if (!catalog.has(pairKey(esc.brand, esc.model)) && carsUsingEsc(db, esc.id).length === 0) {
        db.run('UPDATE escs SET deleted_at = ? WHERE id = ?', [getRepoDeps().now(), esc.id]);
      }
    }
  });
}

/** Point everything that used one ESC id at another and drop the old row. */
function moveEscId(db: Db, from: string, to: string): void {
  db.run("UPDATE car_values SET value = ? WHERE field_key = 'esc_id' AND value = ?", [to, from]);
  db.run("UPDATE history SET old_value = ? WHERE field_key = 'esc_id' AND old_value = ?", [
    to,
    from,
  ]);
  db.run("UPDATE history SET new_value = ? WHERE field_key = 'esc_id' AND new_value = ?", [
    to,
    from,
  ]);
  db.run("UPDATE history SET target_id = ? WHERE target = 'esc' AND target_id = ?", [to, from]);
  db.run('DELETE FROM escs WHERE id = ?', [from]);
}

/** "Castle Creations Mamba X", or just the brand or model when one is missing. */
export function escLabel(esc: Pick<Esc, 'brand' | 'model'>): string {
  return [esc.brand, esc.model].filter((part) => part && part.trim() !== '').join(' ');
}

function requireEsc(db: Db, escId: string): Esc {
  const esc = getEsc(db, escId);

  if (!esc) {
    throw new Error(`ESC ${escId} no longer exists.`);
  }

  return esc;
}

function toEsc(row: EscRow): Esc {
  return {
    id: row.id,
    brand: row.brand,
    model: row.model,
    builtin: row.builtin === 1,
    created_at: row.created_at,
    deleted_at: row.deleted_at,
  };
}

const FEATURED_KEYS = FEATURED_ESCS.map((esc) => pairKey(esc.brand, esc.model));

function featuredRank(esc: Esc): number {
  const index = FEATURED_KEYS.indexOf(pairKey(esc.brand, esc.model));

  return index === -1 ? FEATURED_KEYS.length : index;
}

/** Case-insensitive, with numbers in order: MAX4 before MAX10. */
function compareText(a: string | null, b: string | null): number {
  return (a ?? '').localeCompare(b ?? '', 'en', { numeric: true, sensitivity: 'base' });
}
